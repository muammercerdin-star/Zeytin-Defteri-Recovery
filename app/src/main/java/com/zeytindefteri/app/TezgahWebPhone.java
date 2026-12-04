package com.zeytindefteri.app;
import org.json.*;
import java.security.KeyPair;
import java.util.*;
import java.util.function.Consumer;

/** Android'siz gerçek telefon protokol motoru. Tek istemci executor'ından çağrılır. */
public final class TezgahWebPhone implements AutoCloseable {
    public interface Commands {
        void output(Consumer<JSONObject> listener);
        boolean writable();
        JSONObject submit(JSONObject request);
        JSONObject read(String operation, JSONObject args) throws Exception;
        void downgrade();
        void decide(String id, boolean approve);
        void tick();
        void backupDone(String id, boolean ok, String message);
        void close();

        /**
         * Bağlantı açılınca "onaylandi" paketine eklenecek yetenek/rol alanları (yaghane_destek, kullanici_rol).
         * Varsayılan boş: alan eklemeyen eski uygulamalarla aynı paket gider.
         */
        default JSONObject capabilities() {
            return new JSONObject();
        }
    }

    public interface Enrollment {
        JSONObject enroll(JSONObject request, String capability) throws Exception;
    }
    private Enrollment enrollment;
    public void enrollment(Enrollment listener) {
        enrollment = listener;
    }
    private boolean persistentDevice;
    private Commands commands;

    /** Kayıt hatasında kullanıcıya gerçek nedeni söyle (yalnız bizim yazdığımız kısa Türkçe mesajlar geçer). */
    static String enrollFailure(Exception e) {
        String base = "Bilgisayar kaydedilemedi. Bu bağlantı geçici olarak devam ediyor.";
        if (!(e instanceof IllegalArgumentException)) return base;
        String reason = e.getMessage();
        if (reason == null || reason.isEmpty() || reason.length() > 120) return base;
        return base + " Neden: " + reason;
    }

    public void commands(Commands handler) {
        if (active) throw new IllegalStateException("Oturum zaten başladı.");
        commands = handler;
        handler.output(this::send);
    }

    private JSONArray permissions() {
        JSONArray result = new JSONArray().put("tezgah.read");
        if (commands != null && commands.writable()) result.put("tezgah.write");
        return result;
    }

    public void downgrade() {
        if (commands == null) return;
        commands.downgrade();
        send(TezgahWebDto.json("v", 1, "type", "olay", "event", "yetki_degisti", "permissions", permissions()));
    }

    public void decide(String id, boolean approve) {
        if (commands != null) commands.decide(id, approve);
    }

    public void tick() {
        if (commands != null) commands.tick();
    }

    public void backupDone(String id, boolean ok, String message) {
        if (commands != null) commands.backupDone(id, ok, message);
    }

    /** QR'ın en uzun ömrü. Telefon bunu okuttuğu andan itibaren kendi kronometresiyle sayar. */
    static final long QR_LIFE_MS = 90000;

    /** TezgahWebClient.clock() ile aynı monotonik saat (ms). */
    static long mono() {
        return System.nanoTime() / 1000000;
    }

    public static final class Qr {
        public final String room,capability,secret,browserKey,nb;public final long expiresAt;
        /**
         * Yerel son tarih (monotonik ms). Telefon saati relay saatiyle karşılaştırılmaz: operatörden
         * ayarlanan saatler onlarca saniye kayabiliyor ve bu, eşleşmeyi rastgele bozuyordu. Asıl süre
         * denetimi relay'dedir (süresi dolan odaya bağlantı 410 ile reddedilir).
         */
        public final long localDeadline;
        private Qr(JSONObject j,long localDeadline)throws Exception{room=j.getString("room");capability=j.getString("phoneCapability");secret=j.getString("secret");browserKey=j.getString("browserPublicKey");nb=j.getString("nb");expiresAt=j.getLong("expiresAt");this.localDeadline=localDeadline;}
        public boolean compact() {
            return browserKey.isEmpty();
        }

        private static byte[] derive(String room, String secret, String purpose) {
            return TezgahWebCrypto.hkdf(TezgahWebCrypto.unbase64(room), TezgahWebCrypto.unbase64(secret),
                    TezgahWebProtocol.utf8("zd-web/compact-" + purpose + "/v1"), 32);
        }

        public Qr resolve(JSONObject frame, long seconds) throws Exception {
            if (!compact() || !room.equals(frame.getString("room"))) throw new IllegalArgumentException("GECERSIZ_ODA");
            String key = frame.getString("browserPublicKey");
            TezgahWebCrypto.publicKey(key);
            byte[] digest = TezgahWebCrypto.sha256(TezgahWebCrypto.concat(
                    TezgahWebProtocol.utf8("zd-web/compact-room/v1\n"), TezgahWebCrypto.unbase64(key)));
            if (!java.security.MessageDigest.isEqual(Arrays.copyOf(digest, 16), TezgahWebCrypto.unbase64(room))) {
                throw new IllegalArgumentException("SABIT_B_UYUSMAZ");
            }
            String nonce = frame.getString("nb");
            TezgahWebProtocol.token(nonce, 32);
            long expires = frame.getLong("expiresAt");
            if (!(frame.get("expiresAt") instanceof Number) || ((Number) frame.get("expiresAt")).doubleValue() != expires) {
                throw new IllegalArgumentException("GECERSIZ_QR");
            }
            byte[] keyMac = derive(room, secret, "bootstrap");
            byte[] message = TezgahWebProtocol.utf8("zd-web/compact-bootstrap/v1\n" + room + "\n" + expires + "\n" + key + "\n" + nonce);
            try {
                if (!java.security.MessageDigest.isEqual(TezgahWebCrypto.hmac(keyMac, message), TezgahWebCrypto.unbase64(frame.getString("mac")))) {
                    throw new IllegalArgumentException("QR_DOGRULANAMADI");
                }
            } finally {
                Arrays.fill(keyMac, (byte) 0);
            }
            // expiresAt MAC ile doğrulandı; telefon saatiyle karşılaştırılmaz (bkz. localDeadline).
            if (expires <= 0) throw new IllegalArgumentException("GECERSIZ_QR");
            if (mono() >= localDeadline) throw new IllegalArgumentException("QR_SURESI_DOLDU");
            return new Qr(TezgahWebDto.json("room", room, "phoneCapability", capability, "secret", secret,
                    "browserPublicKey", key, "nb", nonce, "expiresAt", expires), localDeadline);
        }

        /** v1 QR'da telefon saati için kabul edilen kayma (sn). Gerçek süre denetimi relay'dedir. */
        static final long CLOCK_SKEW_S = 600;

        public static Qr parse(String text,long seconds)throws Exception{
            if(text==null||TezgahWebProtocol.utf8(text).length>2048)throw new IllegalArgumentException("GECERSIZ_QR");
            if (text.startsWith("ZD1.")) {
                if (text.length() != 68) throw new IllegalArgumentException("GECERSIZ_QR");
                byte[] bytes = TezgahWebCrypto.unbase64(text.substring(4));
                String room = TezgahWebCrypto.base64(Arrays.copyOfRange(bytes, 0, 16));
                String secret = TezgahWebCrypto.base64(Arrays.copyOfRange(bytes, 16, 48));
                byte[] cap = derive(room, secret, "phone-cap");
                try {
                    return new Qr(TezgahWebDto.json("room", room, "phoneCapability", TezgahWebCrypto.base64(cap),
                            "secret", secret, "browserPublicKey", "", "nb", "", "expiresAt", seconds + 90), mono() + QR_LIFE_MS);
                } finally {
                    Arrays.fill(bytes, (byte) 0);
                    Arrays.fill(cap, (byte) 0);
                }
            }
            JSONObject j=new JSONObject(text);Set<String> fields=new HashSet<>(Arrays.asList("kind","v","room","expiresAt","phoneCapability","secret","browserPublicKey","nb"));
            if(j.length()!=fields.size())throw new IllegalArgumentException("GECERSIZ_QR");for(Iterator<String> it=j.keys();it.hasNext();)if(!fields.contains(it.next()))throw new IllegalArgumentException("GECERSIZ_QR");
            if(!"ZD_WEB_PAIR".equals(j.optString("kind"))||!(j.get("v") instanceof Number)||((Number)j.get("v")).doubleValue()!=1.0)throw new IllegalArgumentException("SURUM_DESTEKLENMIYOR");
            if(!(j.get("expiresAt") instanceof Number)||((Number)j.get("expiresAt")).doubleValue()!=j.getLong("expiresAt"))throw new IllegalArgumentException("GECERSIZ_QR");
            Qr q=new Qr(j,mono()+QR_LIFE_MS);if(q.expiresAt<=seconds-CLOCK_SKEW_S||q.expiresAt>seconds+90+CLOCK_SKEW_S)throw new IllegalArgumentException("QR_SURESI_DOLDU");
            TezgahWebProtocol.token(q.room,16);TezgahWebProtocol.token(q.capability,32);TezgahWebProtocol.token(q.secret,32);TezgahWebProtocol.token(q.nb,32);TezgahWebCrypto.publicKey(q.browserKey);return q;
        }
    }
    private Qr qr;private final TezgahWebRepository repository;private final Consumer<String> output;private final Consumer<Boolean> state;
    private TezgahWebCrypto.Keys keys;private TezgahWebCrypto.Channel channel;private TezgahWebCrypto.ResumeGuard guard;
    private final TezgahWebProtocol.Approval approval=new TezgahWebProtocol.Approval();
    private String session,epoch,capability,np;private byte[] resumeTranscript,phoneProof,root;
    private boolean localApproval,peerConfirmed,consuming,active,ready,closed;private long lost=-1,activeAt;
    public TezgahWebPhone(Qr qr,TezgahWebRepository repository,Consumer<String> output,Consumer<Boolean> state)throws Exception{
        this.qr=qr;this.repository=repository;this.output=output;this.state=state;capability=qr.capability;
        if (!qr.compact()) initializePairing();
    }

    public TezgahWebPhone(String room, TezgahWebCrypto.Keys deviceKeys, TezgahWebRepository repository,
            Consumer<String> output, Consumer<Boolean> state, Commands commands) throws Exception {
        this.qr = new Qr(TezgahWebDto.json("room", room, "phoneCapability", "", "secret", "", "browserPublicKey", "", "nb", "", "expiresAt", 0), Long.MAX_VALUE);
        this.repository = repository;
        this.output = output;
        this.state = state;
        this.keys = deviceKeys;
        persistentDevice = true;
        if (commands != null) commands(commands);
        session = TezgahWebCrypto.base64(Arrays.copyOfRange(keys.transcriptHash, 0, 16));
        epoch = TezgahWebCrypto.base64(Arrays.copyOfRange(keys.transcriptHash, 16, 32));
        approval.peerConfirmed();
        approval.phoneApproved();
        active = true;
        activeAt = System.nanoTime() / 1000000;
        root = keys.resumeRoot();
        guard = new TezgahWebCrypto.ResumeGuard(session, epoch, root);
    }

    public void activateDevice() {
        activate();
    }

    private void initializePairing() throws Exception {
        np=TezgahWebCrypto.base64(TezgahWebCrypto.random(32));KeyPair p=TezgahWebCrypto.keyPair();
        TezgahWebCrypto.Pairing pairing=new TezgahWebCrypto.Pairing(qr.room,qr.expiresAt,TezgahWebCrypto.unbase64(qr.secret),qr.browserKey,qr.nb);
        if(mono()>=qr.localDeadline)throw new IllegalArgumentException("QR_SURESI_DOLDU");
        try{keys=pairing.phoneKeys(p,np,qr.expiresAt-1);}finally{pairing.close();}
        session=TezgahWebCrypto.base64(Arrays.copyOfRange(keys.transcriptHash,0,16));epoch=TezgahWebCrypto.base64(Arrays.copyOfRange(keys.transcriptHash,16,32));
        hello=TezgahWebDto.json("v",1,"type","phone_hello","room",qr.room,"phonePublicKey",TezgahWebCrypto.base64(p.getPublic().getEncoded()),"np",np,"proof",TezgahWebCrypto.base64(TezgahWebCrypto.proof(keys.confirmation(),"phone-hello",keys.transcriptHash))).toString();
    }
    private void sendHello() {
        if (qr.compact()) {
            output.accept(TezgahWebDto.json("v", 1, "type", "bootstrap_request", "room", qr.room).toString());
        } else {
            output.accept(hello);
        }
    }

    private String hello;
    public String room(){return qr.room;}
    public boolean ready(){return ready&&!closed;}
    public boolean canReconnect(long now){return !closed&&(active?lost>=0&&now-lost<=300000:now<qr.localDeadline);}
    public void opened(){if(closed)return;output.accept(TezgahWebDto.json("v",1,"type","auth","room",qr.room,"role","phone","capability",capability).toString());}
    public void approve(){if(closed)throw new IllegalArgumentException("OTURUM_IPTAL");localApproval=true;tryConsume();}
    private void tryConsume(){if(localApproval&&peerConfirmed&&!consuming&&!active){approval.phoneApproved();consuming=true;output.accept(TezgahWebDto.json("v",1,"type","consume","session",session).toString());}}
    public void disconnected(long now){if(closed)return;ready=false;state.accept(false);if(!active)consuming=false;if(active){if(lost<0)lost=now;guard.disconnected(now);if(channel!=null)channel.close();channel=null;}}
    public void receive(String raw,long now)throws Exception{
        if(closed)throw new IllegalArgumentException("OTURUM_IPTAL");
        if(TezgahWebProtocol.utf8(raw).length>65536)throw new IllegalArgumentException("BOYUT_SINIRI");
        JSONObject f=new JSONObject(raw);if(f.optInt("v")!=1)throw new IllegalArgumentException("SURUM_DESTEKLENMIYOR");String type=f.optString("type");
        if(type.equals("auth_ok")){if(!active&&f.optString("stage").equals("pending"))sendHello();else if(!active)throw new IllegalArgumentException("YENI_QR_GEREKLI");return;}
        if(type.equals("peer_left")){if(active&&"browser".equals(f.optString("role")))disconnected(now);return;}
        if(type.equals("peer_joined")){if("browser".equals(f.optString("role"))){if(active)disconnected(now);else sendHello();}return;}
        if (type.equals("bootstrap")) {
            if (active || !qr.compact()) return;
            qr = qr.resolve(f, now / 1000);
            initializePairing();
            sendHello();
            return;
        }
        if(type.equals("pong")||type.equals("hiz_siniri"))return;
        if(!active&&now>=qr.localDeadline)throw new IllegalArgumentException("QR_SURESI_DOLDU");
        if(type.equals("web_finished")&&active)return;
        if(type.equals("web_finished")&&!active){
            if(!qr.room.equals(f.getString("room")))throw new IllegalArgumentException("GECERSIZ_ODA");
            TezgahWebCrypto.verify(keys.confirmation(),"web-finished",keys.transcriptHash,TezgahWebCrypto.unbase64(f.getString("proof")));
            peerConfirmed=true;approval.peerConfirmed();tryConsume();return;
        }
        if(type.equals("consumed")&&!active&&consuming&&approval.canRead()){
            if(!session.equals(f.getString("session")))throw new IllegalArgumentException("GECERSIZ_OTURUM");capability=f.getString("capability");TezgahWebProtocol.token(capability,32);
            active=true;activeAt=now;root=keys.resumeRoot();guard=new TezgahWebCrypto.ResumeGuard(session,epoch,root);hello=null;activate();return;
        }
        if(type.equals("resume_offer")&&active){
            if(ready)disconnected(now);if(!canReconnect(now)||!session.equals(f.getString("session"))||!epoch.equals(f.getString("oldEpoch")))throw new IllegalArgumentException("RESUME_RED");
            String next=f.getString("epoch");np=TezgahWebCrypto.base64(TezgahWebCrypto.random(32));resumeTranscript=TezgahWebProtocol.resumeTranscript(session,epoch,next,f.getString("nb"),np);
            phoneProof=TezgahWebCrypto.proof(root,"resume-phone",TezgahWebCrypto.sha256(resumeTranscript));pendingEpoch=next;pendingNb=f.getString("nb");
            output.accept(TezgahWebDto.json("v",1,"type","resume_answer","np",np,"proof",TezgahWebCrypto.base64(phoneProof)).toString());return;
        }
        if(type.equals("resume_finished")&&active&&resumeTranscript!=null){
            TezgahWebCrypto.Keys next=guard.accept(now,epoch,pendingEpoch,pendingNb,np,phoneProof,TezgahWebCrypto.unbase64(f.getString("proof")));
            keys.close();keys=next;Arrays.fill(root,(byte)0);root=keys.resumeRoot();epoch=pendingEpoch;resumeTranscript=null;phoneProof=null;lost=-1;
            output.accept(TezgahWebDto.json("v",1,"type","resume_complete").toString());activate();return;
        }
        if(type.equals("encrypted")){
            if(!ready()||!approval.canRead())throw new IllegalArgumentException("ONAY_GEREKLI");
            JSONObject request=new JSONObject(new String(channel.open(TezgahWebProtocol.Frame.parse(raw)),java.nio.charset.StandardCharsets.UTF_8));
            if ("device_enroll".equals(request.optString("type"))) {
                try {
                    if (enrollment == null) throw new IllegalArgumentException("Bu bağlantıda cihaz kaydı desteklenmiyor.");
                    JSONObject result = enrollment.enroll(request, capability);
                    send(TezgahWebDto.json("v", 1, "type", "device_enrolled", "ok", true, "device", result));
                } catch (Exception e) {
                    send(TezgahWebDto.json("v", 1, "type", "device_enrolled", "ok", false,
                            "message", enrollFailure(e)));
                }
                return;
            }
            if ("komut".equals(request.optString("type"))) {
                if (commands != null) send(commands.submit(request));
                else send(TezgahWebDto.json("v", 1, "type", "komut_sonucu", "id", request.optString("id"),
                        "durum", "reddedildi", "hata", "Bu bilgisayar yalnız görüntüleme yetkisine sahip."));
                return;
            }
            String id=request.optString("id","");if(!id.matches("[A-Za-z0-9_-]{1,64}")||request.optInt("v")!=1||!request.optString("type").equals("istek"))throw new IllegalArgumentException("GECERSIZ_ISTEK");
            String op=request.optString("op");try{
                if(!op.equals("bugunun_alimlari") && commands == null)throw new IllegalArgumentException("SALT_OKUNUR");
                JSONObject args=request.optJSONObject("args");if(args==null)args=new JSONObject();
                JSONObject data = op.equals("bugunun_alimlari") ? repository.read(args,System.currentTimeMillis()) : commands.read(op, args);send(TezgahWebDto.json("v",1,"type","cevap","id",id,"op",op,"ok",true,"data",data));
            }catch(Exception e){String code=e instanceof IllegalArgumentException?e.getMessage():"VERI_OKUNAMADI";send(TezgahWebDto.json("v",1,"type","hata","id",id,"code",safeCode(code),"message","Veri okunamadı. Telefonda bağlantıyı kontrol et.","retryable",true));}
            return;
        }
        throw new IllegalArgumentException("GECERSIZ_AKIS");
    }
    private String pendingEpoch,pendingNb;
    private static String safeCode(String code){return code!=null&&code.matches("[A-Z_]{1,40}")?code:"VERI_OKUNAMADI";}
    private void activate() {
        channel = new TezgahWebCrypto.Channel(keys, session, epoch, "p2w");
        ready = true;
        JSONObject approved = TezgahWebDto.json("v", 1, "type", "onaylandi", "session", session,
                "permissions", permissions(),
                "maxAgeSeconds", persistentDevice ? 2592000 : 28800,
                "idleLockSeconds", persistentDevice ? 1800 : 300);
        addCapabilities(approved);
        send(approved);
        state.accept(true);
    }

    /**
     * Yeni alanlar mevcut alanların üzerine yazılmaz; eski web sayfaları bilmedikleri alanları yok sayar.
     * Salt görüntüleme bağlantısında (komut motoru yok) alan eklenmez: web yağhane özelliğini açmaz.
     */
    private void addCapabilities(JSONObject approved) {
        if (commands == null) {
            return;
        }
        JSONObject extra = commands.capabilities();
        if (extra == null) {
            return;
        }
        Iterator<String> keys = extra.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            if (approved.has(key)) {
                continue;
            }
            try {
                approved.put(key, extra.get(key));
            } catch (JSONException ignored) {
                // Kodlanamayan ek alan bağlantıyı bozmaz; eski paket aynen gider.
            }
        }
    }
    private void send(JSONObject payload){if(!ready()||!approval.canRead())return;output.accept(channel.seal(TezgahWebProtocol.utf8(payload.toString())).json());}
    public void changed(long revision){if(ready())send(TezgahWebDto.json("v",1,"type","olay","event","veri_degisti","sourceEpoch",TezgahWebChanges.SOURCE,"revision",Long.toString(revision),"scopes",new JSONArray().put("alimlar")));}
    public String expiryMessage() {
        return active ? "Yeniden bağlanma veya oturum süresi doldu. Yeni QR okut." : "QR'ın süresi doldu. Yeni QR okut.";
    }

    public boolean expired(long now){return closed||(active&&now-activeAt>=(persistentDevice ? 2592000000L : 28800000L))||(!active&&now>=qr.localDeadline)||(active&&lost>=0&&now-lost>300000);}
    public void close(){if(commands!=null)commands.close();closed=true;ready=false;approval.close();if(channel!=null)channel.close();if(guard!=null)guard.close();if(keys!=null)keys.close();if(root!=null)Arrays.fill(root,(byte)0);repository.close();hello=null;capability=null;state.accept(false);}
}
