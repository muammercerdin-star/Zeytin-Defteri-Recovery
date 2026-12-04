package com.zeytindefteri.app;

import android.animation.ValueAnimator;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.bumptech.glide.Glide;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;

import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import java.util.Locale;

/**
 * Zeytin Defteri - Tek Ekran Uygulama Kabuğu
 *
 * Alt menü mevcut bölümleri gösterir; Elek mevcut ElekActivity ile açılır.
 * Ortadaki asistanın sesli komut ve hızlı kayıt davranışları korunur.
 * Firebase/Firestore ve yerel SQLite altyapısı korunur.
 */
public class ProducerFeedActivity extends Activity {

    private static final int BG = GreenTheme.color(R.color.zd_bg);
    private static final int CARD = GreenTheme.color(R.color.zd_card);
    private static final int GREEN = GreenTheme.color(R.color.zd_green);
    private static final int GREEN_DARK = GreenTheme.color(R.color.zd_text);
    private static final int GREEN_SOFT = GreenTheme.color(R.color.zd_green_soft);
    private static final int TEXT = GreenTheme.color(R.color.zd_text);
    private static final int MUTED = GreenTheme.color(R.color.zd_muted);
    private static final int BORDER = GreenTheme.color(R.color.zd_border);
    private static final int NAV_ACTIVE = GreenTheme.color(R.color.zd_nav_active);
    private static final int RED = GreenTheme.color(R.color.zd_danger);

    private static final String HOME_ACTIVE_GARDEN_SETTING =
            "home_active_garden_id";

    private DatabaseHelper db;
    private GardenRepository gardenRepository;
    private FeedManager feedManager;
    private SocialCloudRepository cloudRepository;
    private MarketRepository marketRepository;
    private ReactionManager reactionManager;
    private CommentManager commentManager;
    private PrivateCloudSyncManager privateCloudSyncManager;
    private WeatherRepository weatherRepository;

    private TodayState activeTodayState;
    private HomeWeatherState homeWeather;
    private static final long WEATHER_REFRESH_MS = 10 * 60 * 1000L;
    private static final class HomeWeatherState {
        String key, coordinates, fingerprint;
        View hero;
        TodayState today;
        WeatherRepository.WeatherForecast forecast;
        WeatherRepository.WeatherSnapshot current;
        boolean forecastPending, currentPending;
        long forecastAttempt, currentAttempt;
        Runnable refresh;
        Runnable expandForecast;
        View weatherCard;
    }
    private String homeWeatherKey(HomeGardenSnapshot garden) {
        return currentUserKey()+"|"+garden.id+"|"+safe(garden.province,"")+"|"+
                safe(garden.district,"")+"|"+safe(garden.neighborhood,"")+"|"+safe(garden.name,"");
    }
    private String weatherCoordinates(long gardenId) {
        String prefix="weather_geo:"+gardenId+":";
        return db.getSetting(prefix+"lat","")+"|"+db.getSetting(prefix+"lon","");
    }
    private String weatherFingerprint(WeatherRepository.WeatherForecast forecast) {
        StringBuilder out=new StringBuilder();
        for(WeatherRepository.HourlyForecast h:forecast.hourly)
            out.append(h.timeIso).append('|').append(h.hourLabel).append('|').append(h.temperatureC).append('|')
                .append(h.apparentTemperatureC).append('|').append(h.windKmh).append('|').append(h.humidity).append('|')
                .append(h.precipitationProbability).append('|').append(h.weatherCode).append('|').append(h.isDay)
                .append('|').append(h.condition).append('|').append(h.icon).append(';');
        for(WeatherRepository.DailyForecast d:forecast.daily)
            out.append(d.dateIso).append('|').append(d.maxTemperatureC).append('|').append(d.minTemperatureC)
                .append('|').append(d.precipitationProbability).append('|').append(d.weatherCode)
                .append('|').append(d.condition).append('|').append(d.icon).append(';');
        return out.toString();
    }
    private boolean weatherStateCurrent(HomeWeatherState state) {
        return !isFinishing() && !isDestroyed() && homeWeather==state
                && state.key.equals(homeWeatherKey(state.today.garden));
    }

    private ZeytinAssistantController zeytinAssistant;
    /** Alt menüdeki asistan düğmesinin yazısı ve panelin açık olup olmadığı (Siri tarzı canlanma). */
    private TextView assistantNavLabel;
    private boolean assistantOpen;
    private FirebaseAuth firebaseAuth;

    private LinearLayout contentHost;
    private LinearLayout bottomNav;
    private View persistentHeader;
    private SettingsContentHost settingsContent;

    // Zeytin Ligi ekranini alt menude gidip gelince yeniden kurma.
    // Ayni sezon/kullanici icin mevcut View korunur; boylece kartlar tekrar
    // skeleton -> veri gecisi yapip gozle gorunur sekilde "kip kip" etmez.
    private SocialBlockRepository socialBlocks;
    private ZeytinLeagueContainerView reportsSectionCache;
    private int reportsSectionCacheYear = Integer.MIN_VALUE;
    private String reportsSectionCacheUid = "";

    private LinearLayout feedContainer;
    private LinearLayout categoryContainer;

    private LinearLayout marketStrip;
    private TextView marketStripTitle;
    private TextView marketStripSubtitle;
    private int marketStripSerial;
    private TextView composerTopic;
    private TextView typingLine;
    private ChatTypingRepository chatTyping;
    private TextView seasonButton;
    private TextView chatSectionTitle;
    private EditText messageInput;

    private boolean publishingText;
    private final Map<Long, FeedReplyPreview> feedReplyPreviews = new HashMap<>();
    private final SimpleDateFormat feedThreadDate = new SimpleDateFormat("dd MMM HH:mm",new Locale("tr","TR"));
    private final SimpleDateFormat feedThreadClock = new SimpleDateFormat("HH:mm",new Locale("tr","TR"));
    private static final class FeedReplyPreview {
        String cloudId, uid, name, content, parentId, replyToName;
        long createdAt;
        int cachedCount;
    }
    private CommentCloudRepository replyOutbox;
    private String currentSection = "MEYDAN";
    /** Ana sayfada gezen maskot (yalnız HOME görünürken, uygulama öndeyken). */
    private TanecikWalker tanecik;
    private boolean screenResumed;
    /** Ana sayfanın takvim kartından: seçili bahçede son hasattan bu yana gün (-1: yok). */
    private long tanecikLastHarvest = -1;
    private boolean tanecikHasGarden;
    private boolean liveFeedFirstEvent;
    private String activeType = "ALL";

    private final List<LinearLayout> categoryViews =
            new ArrayList<>();

    private ZeytinAssistantOrbView assistantOrb;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (getActionBar() != null) {
            getActionBar().hide();
        }

        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        getWindow().getDecorView().setSystemUiVisibility(0);

        // Kullanım şekli: tezgâhçı (ya da en son Tezgâh'ta kalan "ikisi de") uygulamayı Tezgâh ana ekranıyla açar.
        // Ayarlar, sohbet, asistan gibi özel bir bölüm istendiyse yönlendirilmez.
        Intent opened = getIntent();
        boolean explicit = opened != null && (opened.getBooleanExtra(TezgahHomeActivity.EXTRA_STAY_FEED, false)
                || opened.hasExtra("open_section") || opened.getBooleanExtra("open_assistant", false)
                || opened.hasExtra("open_category"));
        if (new SessionManager(this).hasSession()
                && UserRole.opensTezgah(RoleActivity.role(this), RoleActivity.lastView(this), explicit)) {
            startActivity(new Intent(this, TezgahHomeActivity.class));
            finish();
            return;
        }
        if (YaghaneHomeActivity.redirect(this, explicit)) {
            finish();
            return;
        }

        db = new DatabaseHelper(this);
        gardenRepository = new GardenRepository(db);

        try {
            firebaseAuth = FirebaseAuth.getInstance();
        } catch (Exception ignored) {
            firebaseAuth = null;
        }

        socialBlocks = new SocialBlockRepository(this);

        privateCloudSyncManager =
                new PrivateCloudSyncManager(db);

        feedManager =
                new FeedManager(db);

        cloudRepository =
                new SocialCloudRepository(this, db);
        replyOutbox = new CommentCloudRepository(db);

        marketRepository =
                new MarketRepository(db);

        weatherRepository =
                new WeatherRepository(db);

        reactionManager =
                new ReactionManager(
                        this,
                        db,
                        this::loadFeed
                );

        commentManager =
                new CommentManager(
                        this,
                        db,
                        new CommentManager.UserProvider() {
                            @Override
                            public String getUserKey() {
                                return currentUserKey();
                            }

                            @Override
                            public String getUserName() {
                                return currentUserName();
                            }
                        },
                        this::loadFeed
                );

        applyRequestedCategory(getIntent());
        View appShell = buildAppShell();
        // Tanecik'in gezdiği sahne: kabuğun üstünde ince bir katman (kendisi dokunuş yakalamaz).
        FrameLayout stage = new FrameLayout(this);
        stage.addView(appShell, new FrameLayout.LayoutParams(-1, -1));
        setContentView(stage);
        tanecik = new TanecikWalker(this, stage, navZeminIsareti, this::homeScroll, this::tanecikFacts, this::tanecikAction);
        // Kullanım şekli henüz seçilmediyse bir kez sorulur (eski kullanıcılar dahil).
        if (new SessionManager(this).hasSession() && !UserRole.chosen(RoleActivity.role(this))) {
            contentHost.post(() -> { if (!isFinishing()) RoleActivity.open(this, false, true); });
        } else if (UserRole.BOTH.equals(RoleActivity.role(this))) {
            RoleActivity.setLastView(this, UserRole.VIEW_GARDEN);
        }

        String requested =
                getIntent() == null
                        ? null
                        : getIntent().getStringExtra(
                        "open_section"
                );

        showSection(
                TextUtils.isEmpty(requested)
                        ? "HOME"
                        : requested
        );

        if (getIntent() != null && getIntent().getBooleanExtra("open_assistant", false)) {
            getIntent().removeExtra("open_assistant");
            if (contentHost != null) {
                contentHost.post(this::openZeytinAssistant);
            }
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);

        setIntent(intent);
        applyRequestedCategory(intent);

        String requested =
                intent == null
                        ? null
                        : intent.getStringExtra(
                        "open_section"
                );

        if (!TextUtils.isEmpty(requested)) {
            showSection(requested);
        }

        if (intent != null && intent.getBooleanExtra("open_assistant", false)) {
            intent.removeExtra("open_assistant");
            if (contentHost != null) {
                contentHost.post(this::openZeytinAssistant);
            }
        }
    }

    private void applyRequestedCategory(Intent intent) {
        String category = intent == null ? null : intent.getStringExtra("open_category");
        if (category != null && java.util.Arrays.asList("ALL","MARKET","HARVEST","PEST","IRRIGATION","SALE").contains(category)) {
            activeType = category;
            intent.removeExtra("open_category");
        }
    }

    private TextView bellBadge;

    /** Zil rozetinde okunmamış bildirim sayısı (yoksa gizli). Okuma hafiftir: tek COUNT sorgusu. */
    private void refreshBellBadge() {
        if (bellBadge == null) return;
        int n = 0;
        try {
            DatabaseHelper h = new DatabaseHelper(this);
            try { n = NotificationInbox.unread(h.getReadableDatabase(), h.getActiveOwnerUid()); } finally { h.close(); }
        } catch (RuntimeException ignored) { }
        bellBadge.setVisibility(n > 0 ? View.VISIBLE : View.GONE);
        bellBadge.setText(n > 9 ? "9+" : String.valueOf(n));
        View frame = (View) bellBadge.getParent();
        if (frame != null) frame.setContentDescription(n > 0 ? n + " okunmamış bildirim" : "Bildirimler");
    }

    @Override
    protected void onResume() {
        super.onResume();
        screenResumed = true;
        updateTanecik();
        refreshBellBadge();
        if (settingsContent != null && "PROFILE".equals(currentSection)) settingsContent.resume();
        if (socialBlocks != null) socialBlocks.stop();
        socialBlocks = new SocialBlockRepository(this);
        socialBlocks.start(fresh -> { if (!isFinishing() && !isDestroyed()) loadFeed(); });
        PushRegistration.requestPermission(this);
        // Moderatörlük ve susturma bilgisini tazele (Sohbet'te yazmadan önce kullanılır).
        ChatGuard.refresh(this);

        // Maliyet: canlı dinleme yalnız Sohbet sekmesi açıkken (diğer sekmelerde bulut okunmaz).
        if (cloudRepository != null && "MEYDAN".equals(currentSection) && !TanitimModu.active(this)) {
            // Tek seferlik senkron yerine canlı dinleme: ekran açıkken gelen yeni mesajlar, silinen
            // gönderiler ve başka telefondan yapılan değişiklikler yenileme beklemeden görünür.
            liveFeedFirstEvent = true;
            cloudRepository.startLiveSync(success -> runOnUiThread(this::onLiveFeedChanged));
        }

        if (cloudRepository != null) cloudRepository.retryPendingPosts();
        if ("MEYDAN".equals(currentSection) && typingLine != null) startTypingWatch();
        if (replyOutbox != null) replyOutbox.flushPending();
        syncPrivateCloudData();
        // Paylaş penceresinden dönüşte Ana Sayfa'yı baştan kurmaya gerek yok: veri değişmedi.
        // (Senkron geri çağrıları gerekirse yine yeniler; kaydırma konumu korunur.)
        boolean returningFromShare = skipNextHomeRefresh && "HOME".equals(currentSection);
        skipNextHomeRefresh = false;
        if (!returningFromShare) refreshCurrentSection();
    }

    private View buildAppShell() {
        LinearLayout root =
                new LinearLayout(this);

        root.setOrientation(
                LinearLayout.VERTICAL
        );

        root.setBackgroundColor(BG);

        persistentHeader =
                buildPersistentHeader();

        root.addView(
                persistentHeader,
                new LinearLayout.LayoutParams(
                        -1,
                        dp(76)
                )
        );

        contentHost =
                new LinearLayout(this);

        contentHost.setOrientation(
                LinearLayout.VERTICAL
        );

        root.addView(
                contentHost,
                new LinearLayout.LayoutParams(
                        -1,
                        0,
                        1
                )
        );

        bottomNav =
                buildBottomNav();

        // Menü kabının üstteki taşma şeridi (asistan düğmesi için) içeriğin ÜSTÜNE biner: kap şeffaf, içerik adanın
        // üst kenarına kadar uzanır; arada koyu boşluk kalmaz. Şeritte yalnız asistan düğmesi dokunuş alır.
        LinearLayout.LayoutParams navDisParams = new LinearLayout.LayoutParams(
                -1,
                dp(NAV_DIS_YUKSEKLIK)
        );
        navDisParams.topMargin = -dp(NAV_ORB_TASMA);
        root.addView(
                navDisKap,
                navDisParams
        );

        return root;
    }

    private View buildPersistentHeader() {
        LinearLayout header = row();

        header.setPadding(
                dp(18),
                dp(8),
                dp(16),
                dp(8)
        );

        header.setBackgroundColor(
                GreenTheme.color(R.color.zd_surface)
        );

        ImageView logo =
                new ImageView(this);

        logo.setImageResource(
                R.drawable.ic_olive_logo
        );

        header.addView(
                logo,
                new LinearLayout.LayoutParams(
                        dp(46),
                        dp(46)
                )
        );

        LinearLayout brand =
                new LinearLayout(this);

        brand.setOrientation(
                LinearLayout.VERTICAL
        );

        brand.setPadding(
                dp(10),
                0,
                0,
                0
        );

        brand.addView(
                text(
                        "Zeytin Defteri",
                        24,
                        GREEN_DARK,
                        true
                )
        );

        brand.addView(
                text(
                        "Üretenin, paylaşanın, yanındayız.",
                        12,
                        MUTED,
                        false
                )
        );

        header.addView(
                brand,
                new LinearLayout.LayoutParams(
                        0,
                        -2,
                        1
                )
        );

        seasonButton =
                text(
                        db.getActiveSeasonYear()
                                + " ▾",
                        14,
                        GREEN,
                        true
                );

        seasonButton.setGravity(
                Gravity.CENTER
        );

        seasonButton.setBackground(
                round(
                        CARD,
                        22,
                        BORDER
                )
        );

        seasonButton.setContentDescription(
                "Aktif sezonu değiştir"
        );

        seasonButton.setOnClickListener(
                v -> showSeasonPicker()
        );

        header.addView(
                seasonButton,
                new LinearLayout.LayoutParams(
                        dp(78),
                        dp(44)
                )
        );

        TextView profile =
                circle(
                        "♙",
                        21,
                        CARD,
                        TEXT
                );

        profile.setBackground(
                round(
                        CARD,
                        28,
                        BORDER
                )
        );

        LinearLayout.LayoutParams pp =
                new LinearLayout.LayoutParams(
                        dp(48),
                        dp(48)
                );

        pp.setMargins(
                dp(8),
                0,
                0,
                0
        );

        header.addView(
                profile,
                pp
        );

        profile.setOnClickListener(
                v -> showSection("PROFILE")
        );

        return header;
    }

    private void showSection(String section) {
        // Eski, yalnız kendi kayıtlarını gösteren piyasa ekranı yerine her yol (ana ekran "Bölge fiyatları",
        // asistanın "piyasayı aç"ı) Zeytin Ligi → Piyasa sekmesine gider: bölgenin güncel fiyatı orada.
        if ("MARKET".equals(section)) { openMarketFromChat(); return; }
        if ("PROFILE".equals(section) && "PROFILE".equals(currentSection)
                && settingsContent != null && settingsContent.getParent() == contentHost) {
            settingsContent.refreshContent();
            return;
        }
        final String fromSection = currentSection;   // cross-fade yalnız gerçek sekme değişiminde
        int previousHomeY = -1;
        HomeWeatherState previousWeather = homeWeather;
        if("HOME".equals(currentSection) && "HOME".equals(section) && contentHost!=null
                && contentHost.getChildCount()>0 && contentHost.getChildAt(0) instanceof ScrollView)
            previousHomeY=contentHost.getChildAt(0).getScrollY();
        boolean wasChat = "MEYDAN".equals(currentSection);
        currentSection = section;
        setSeasonReportOpen(false);
        updateTanecik();
        stopTypingWatch();

        if (contentHost == null) {
            return;
        }

        contentHost.removeAllViews();

        feedContainer = null;
        categoryContainer = null;
        marketStrip = null;
        messageInput = null;
        chatSectionTitle = null;

        categoryViews.clear();

        switch (section) {
            case "HOME":
                contentHost.addView(
                        buildHomeSection(),
                        match()
                );
                break;

            case "GARDENS":
                contentHost.addView(
                        buildGardensSection(),
                        match()
                );
                break;

            case "ELEK":
                contentHost.addView(
                        buildElekSection(),
                        match()
                );
                break;

            case "MARKET":
                contentHost.addView(
                        buildMarketSection(),
                        match()
                );
                break;

            case "REPORTS":
                contentHost.addView(
                        buildReportsSection(),
                        match()
                );
                break;

            case "PROFILE":
                contentHost.addView(
                        (settingsContent = new SettingsContentHost(this, this::settingsFingerprint, this::buildProfileSection)),
                        match()
                );
                break;

            default:
                contentHost.addView(
                        buildMeydanSection(),
                        match()
                );

                currentSection = "MEYDAN";
                break;
        }

        // Sohbet sekmesine girince canlı akış başlar, çıkınca durur (okuma maliyeti).
        // Tanıtımda Sohbet uydurma mesajları gösterir: canlı akış (gerçek mesajlar) dinlenmez.
        boolean isChat = "MEYDAN".equals(currentSection) && !TanitimModu.active(this);
        if (cloudRepository != null && isChat && !wasChat) {
            liveFeedFirstEvent = false;
            cloudRepository.startLiveSync(success -> runOnUiThread(this::onLiveFeedChanged));
        } else if (cloudRepository != null && !isChat && wasChat) {
            cloudRepository.stopLiveSync();
        }

        if(previousHomeY>=0 && previousWeather==homeWeather && "HOME".equals(section)
                && contentHost.getChildCount()>0 && contentHost.getChildAt(0) instanceof ScrollView) {
            final ScrollView home=(ScrollView)contentHost.getChildAt(0);
            final int scrollY=previousHomeY;
            // post() bir kare en üstte çizip sonra geri kaydırıyordu ("atlama"). Konumu ilk
            // çizimden ÖNCE geri yükle; içerik kısa kaldıysa en alta sınırla.
            final android.view.ViewTreeObserver observer=home.getViewTreeObserver();
            if(observer.isAlive()) observer.addOnPreDrawListener(new android.view.ViewTreeObserver.OnPreDrawListener() {
                @Override public boolean onPreDraw() {
                    android.view.ViewTreeObserver current=home.getViewTreeObserver();
                    if(current.isAlive())current.removeOnPreDrawListener(this);
                    if(home.getParent()!=contentHost)return true;
                    int content=home.getChildCount()>0?home.getChildAt(0).getHeight():0;
                    home.scrollTo(0,Math.min(scrollY,Math.max(0,content-home.getHeight())));
                    return true;
                }
            });
        }
        if (persistentHeader != null) {
            persistentHeader.setVisibility(
                    ("HOME".equals(currentSection) || "REPORTS".equals(currentSection) || "PROFILE".equals(currentSection)
                            || "MEYDAN".equals(currentSection))
                            ? View.GONE
                            : View.VISIBLE
            );
        }

        // Videodaki gibi yumuşak çapraz geçiş: yeni bölüm içeriği hızlıca belirir (kayma yok).
        // Yalnız gerçek sekme değişiminde; aynı sekme yenilenince (örn. HOME kaydırma geri yükleme) oynamaz.
        if (!currentSection.equals(fromSection)) {
            contentHost.setAlpha(0f);
            contentHost.animate().alpha(1f).setDuration(170).start();
        } else {
            contentHost.setAlpha(1f);
        }

        refreshBottomNav();
    }

    private LinearLayout.LayoutParams match() {
        return new LinearLayout.LayoutParams(
                -1,
                -1
        );
    }

    /** İlk canlı görüntü eski senkron gibi bölümü yeniler; sonrakiler yalnızca Sohbet açıksa akışı. */
    private void onLiveFeedChanged() {
        if (isFinishing() || isDestroyed()) return;
        if (liveFeedFirstEvent) {
            liveFeedFirstEvent = false;
            refreshCurrentSection();
        } else if ("MEYDAN".equals(currentSection) && feedContainer != null) {
            loadFeed();
        }
    }

    private void refreshCurrentSection() {
        if (contentHost == null) {
            return;
        }

        if ("MEYDAN".equals(currentSection)
                && feedContainer != null) {

            refreshMarketStrip();
            loadFeed();

        } else if (seasonReportOpen && "REPORTS".equals(currentSection)) {
            openSeasonReport(); // satış ekleyip dönünce rapor açık ve güncel kalsın
        } else {
            showSection(currentSection);
        }
    }

    @Override
    public void onBackPressed() {
        // Sezon Raporum açıkken geri tuşu uygulamadan çıkmasın, Zeytin Ligi'ne dönsün.
        if (seasonReportOpen && "REPORTS".equals(currentSection)) {
            showSection("REPORTS");
            return;
        }
        super.onBackPressed();
    }

    // =========================================================
    // MEYDAN
    // =========================================================

    private View buildMeydanSection() {
        LinearLayout root =
                new LinearLayout(this);

        root.setOrientation(
                LinearLayout.VERTICAL
        );

        root.setBackgroundColor(BG);

        ScrollView scroll =
                new ScrollView(this);

        scroll.setFillViewport(true);

        scroll.setOverScrollMode(
                View.OVER_SCROLL_NEVER
        );

        LinearLayout body =
                new LinearLayout(this);

        body.setOrientation(
                LinearLayout.VERTICAL
        );

        body.setPadding(
                0,
                0,
                0,
                dp(10)
        );


        body.addView(buildMeydanHeader());

        body.addView(
                buildCategoryRow(),
                new LinearLayout.LayoutParams(
                        -1,
                        dp(56)
                )
        );

        LinearLayout.LayoutParams mp = new LinearLayout.LayoutParams(-1, -2);
        mp.setMargins(dp(16), dp(2), dp(16), dp(12));
        body.addView(buildMarketStrip(), mp);

        body.addView(
                buildChatSectionHeader()
        );

        feedContainer =
                new LinearLayout(this);

        feedContainer.setOrientation(
                LinearLayout.VERTICAL
        );

        feedContainer.setPadding(
                dp(16),
                dp(4),
                dp(16),
                dp(16)
        );

        body.addView(feedContainer);

        scroll.addView(body);

        root.addView(
                scroll,
                new LinearLayout.LayoutParams(
                        -1,
                        0,
                        1
                )
        );

        // "… yazıyor" satırı: mesaj kutusunun hemen üstünde, kimse yazmıyorsa gizli.
        typingLine = text("", 12, MUTED, false);
        typingLine.setPadding(dp(18), dp(4), dp(18), dp(4));
        typingLine.setSingleLine(true);
        typingLine.setEllipsize(android.text.TextUtils.TruncateAt.END);
        typingLine.setVisibility(View.GONE);
        typingLine.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        root.addView(typingLine, new LinearLayout.LayoutParams(-1, -2));

        root.addView(
                buildComposer(),
                new LinearLayout.LayoutParams(
                        -1,
                        dp(66)
                )
        );
        startTypingWatch();

        refreshMarketStrip();
        loadFeed();

        return root;
    }



    /** Sohbet başlığı: büyük uygulama başlığı ve sezon düğmesi yerine sade başlık + profil. */
    private View buildMeydanHeader() {
        LinearLayout header = row();
        header.setPadding(dp(20), dp(16), dp(16), dp(6));
        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        titles.addView(text("Sohbet", 24, TEXT, true));
        titles.addView(text("Bölgendeki üreticilerle konuş", 12, MUTED, false));
        header.addView(titles, new LinearLayout.LayoutParams(0, -2, 1));
        FirebaseUser user = firebaseAuth == null ? null : firebaseAuth.getCurrentUser();
        String uid = user == null ? "" : user.getUid();
        String name = user == null ? "Üretici" : safe(user.getDisplayName(), "Üretici");
        View avatar = feedThreadAvatar(uid, name);
        avatar.setContentDescription("Profil ve ayarlar");
        avatar.setOnClickListener(v -> showSection("PROFILE"));
        header.addView(avatar, new LinearLayout.LayoutParams(dp(44), dp(44)));
        return header;
    }

    private View buildCategoryRow() {
        HorizontalScrollView hsv =
                new HorizontalScrollView(this);
        hsv.setHorizontalScrollBarEnabled(false);
        hsv.setOverScrollMode(
                View.OVER_SCROLL_NEVER
        );
        categoryContainer = row();
        categoryContainer.setPadding(dp(16), dp(6), dp(8), dp(6));
        categoryViews.clear();
        addCategory("Genel", R.drawable.ic_op_chat, "ALL");
        addCategory("Piyasa", R.drawable.ic_op_tag, "MARKET");
        addCategory("Hasat", R.drawable.ic_op_basket, "HARVEST");
        addCategory("Hastalık", R.drawable.ic_op_trap, "PEST");
        addCategory("Sulama", R.drawable.ic_op_water, "IRRIGATION");
        addCategory("Alım-satım", R.drawable.ic_op_truck, "SALE");
        hsv.addView(categoryContainer);
        return hsv;
    }

    private void addCategory(String label, int icon, String type) {
        LinearLayout chip = row();
        chip.setGravity(Gravity.CENTER);
        chip.setPadding(dp(14), 0, dp(14), 0);
        chip.setTag(type);
        ImageView glyph = new ImageView(this);
        glyph.setImageResource(icon);
        chip.addView(glyph, new LinearLayout.LayoutParams(dp(16), dp(16)));
        TextView name = text(label, 13, TEXT, true);
        name.setPadding(dp(6), 0, 0, 0);
        chip.addView(name);
        chip.setContentDescription(label + " sohbeti");
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, dp(40));
        p.setMargins(0, 0, dp(8), 0);
        categoryContainer.addView(chip, p);
        chip.setOnClickListener(v -> {
            activeType = String.valueOf(v.getTag());
            styleCategories();
            updateChatSectionTitle();
            loadFeed();
        });
        categoryViews.add(chip);
        styleCategories();
    }

    private void styleCategories() {
        int soft = GreenTheme.color(R.color.zd_text_soft);
        for (LinearLayout chip : categoryViews) {
            boolean active = activeType.equals(String.valueOf(chip.getTag()));
            chip.setBackground(round(active ? GREEN_SOFT : GreenTheme.color(R.color.zd_surface), 20, active ? GREEN : BORDER));
            chip.setSelected(active);
            ((ImageView) chip.getChildAt(0)).setColorFilter(active ? GREEN : soft);
            ((TextView) chip.getChildAt(1)).setTextColor(active ? GREEN : soft);
        }
        if (composerTopic != null) composerTopic.setText(chatTitleForActiveType());
    }

    private View buildChatSectionHeader() {
        LinearLayout wrap = row();

        wrap.setPadding(
                dp(18),
                dp(3),
                dp(18),
                dp(7)
        );

        chatSectionTitle =
                text(
                        chatTitleForActiveType(),
                        17,
                        TEXT,
                        true
                );

        wrap.addView(
                chatSectionTitle,
                new LinearLayout.LayoutParams(
                        0,
                        -2,
                        1
                )
        );

        TextView newest =
                text(
                        "En yeni",
                        11,
                        MUTED,
                        true
                );

        newest.setGravity(
                Gravity.CENTER_VERTICAL
                        | Gravity.RIGHT
        );

        wrap.addView(newest);

        return wrap;
    }

    private void updateChatSectionTitle() {
        if (chatSectionTitle != null) {
            chatSectionTitle.setText(
                    chatTitleForActiveType()
            );
        }
        if (composerTopic != null) composerTopic.setText(chatTitleForActiveType());
    }

    private String chatTitleForActiveType() {
        switch (activeType) {
            case "MARKET":
                return "#Piyasa";

            case "PEST":
                return "#Hastalık";

            case "HARVEST":
                return "#Hasat";

            case "IRRIGATION":
                return "#Sulama";

            case "SALE":
                return "#Alım-satım";

            default:
                return "#Genel";
        }
    }

    private View buildComposer() {
        LinearLayout holder = row();
        holder.setPadding(dp(12), dp(8), dp(12), dp(8));
        holder.setBackgroundColor(GreenTheme.color(R.color.zd_surface));

        // Seçili konu görünür: mesaj bu konuya gider. Dokununca konu seçici açılır.
        composerTopic = text(chatTitleForActiveType(), 13, GreenTheme.color(R.color.zd_text_soft), true);
        composerTopic.setGravity(Gravity.CENTER_VERTICAL);
        composerTopic.setPadding(dp(12), 0, dp(8), 0);
        composerTopic.setSingleLine(true);
        android.graphics.drawable.Drawable caret = getDrawable(R.drawable.ic_op_down);
        if (caret != null) {
            caret = caret.mutate();
            caret.setTint(MUTED);
            caret.setBounds(0, 0, dp(14), dp(14));
            composerTopic.setCompoundDrawablesRelative(null, null, caret, null);
            composerTopic.setCompoundDrawablePadding(dp(4));
        }
        composerTopic.setBackground(round(CARD, 23, BORDER));
        composerTopic.setContentDescription("Mesaj konusunu seç");
        composerTopic.setOnClickListener(v -> showMeydanTopicPicker());
        holder.addView(composerTopic, new LinearLayout.LayoutParams(-2, dp(46)));

        messageInput = new EditText(this);
        messageInput.setBackgroundTintList(null);
        messageInput.setSingleLine(false);
        messageInput.setMaxLines(3);
        messageInput.setHint("Mesaj yaz…");
        messageInput.setTextSize(14);
        messageInput.setTextColor(TEXT);
        messageInput.setHintTextColor(MUTED);
        messageInput.setPadding(dp(16), dp(4), dp(12), dp(4));
        messageInput.setBackground(round(BG, 23, BORDER));
        messageInput.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) { }
            @Override public void afterTextChanged(android.text.Editable s) {
                if (chatTyping == null || TanitimModu.active(ProducerFeedActivity.this)) return;
                if (s.toString().trim().isEmpty()) chatTyping.clear(); else chatTyping.typing(activeType);
            }
        });
        LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(0, dp(46), 1);
        ip.setMargins(dp(8), 0, dp(8), 0);
        holder.addView(messageInput, ip);

        FrameLayout send = new FrameLayout(this);
        GradientDrawable sendBg = new GradientDrawable();
        sendBg.setShape(GradientDrawable.OVAL);
        sendBg.setColor(GREEN);
        send.setBackground(sendBg);
        ImageView sendIcon = new ImageView(this);
        sendIcon.setImageResource(R.drawable.ic_op_send);
        sendIcon.setColorFilter(BG);
        send.addView(sendIcon, new FrameLayout.LayoutParams(dp(20), dp(20), Gravity.CENTER));
        send.setContentDescription("Mesajı gönder");
        holder.addView(send, new LinearLayout.LayoutParams(dp(46), dp(46)));
        send.setOnClickListener(v -> {
            String draft = messageInput == null ? "" : messageInput.getText().toString().trim();
            if (draft.isEmpty()) {
                Toast.makeText(this, "Önce bir mesaj yaz.", Toast.LENGTH_SHORT).show();
                return;
            }
            sendMeydanText(send);
        });
        return holder;
    }

    private final Runnable typingDots = new Runnable() {
        private int step;
        @Override public void run() {
            if (typingLine == null || typingLine.getVisibility() != View.VISIBLE) return;
            String base = String.valueOf(typingLine.getTag() == null ? "" : typingLine.getTag());
            step = (step + 1) % 4;
            typingLine.setText(base + " " + "•••".substring(0, Math.max(1, step)));
            typingLine.postDelayed(this, 450);
        }
    };

    /** Sohbet ekranı açıkken başkalarının "yazıyor" bilgisini dinler. */
    private void startTypingWatch() {
        if (TanitimModu.active(this)) return;   // tanıtımda gerçek kişilerin "yazıyor" bilgisi gösterilmez
        if (chatTyping == null) chatTyping = new ChatTypingRepository(this);
        java.util.Set<String> hidden = socialBlocks == null ? new java.util.HashSet<>() : socialBlocks.blockedIds();
        chatTyping.start(hidden, typers -> runOnUiThread(() -> {
            if (typingLine == null) return;
            String label = ChatTypingRepository.label(typers, activeType);
            if (label.isEmpty()) {
                typingLine.setVisibility(View.GONE);
                typingLine.removeCallbacks(typingDots);
                return;
            }
            boolean wasHidden = typingLine.getVisibility() != View.VISIBLE;
            typingLine.setTag(label);
            typingLine.setContentDescription(label);
            if (wasHidden) {
                typingLine.setText(label + " •");
                typingLine.setVisibility(View.VISIBLE);
                typingLine.postDelayed(typingDots, 450);
            }
        }));
    }

    private void stopTypingWatch() {
        if (chatTyping != null) { chatTyping.clear(); chatTyping.stop(); }
        if (typingLine != null) { typingLine.removeCallbacks(typingDots); typingLine.setVisibility(View.GONE); }
    }

    private void sendMeydanText(View send) {
        if (publishingText || messageInput == null) return;
        if (TanitimModu.active(this)) {   // tanıtımdan gerçek Meydan'a mesaj gitmez
            Toast.makeText(this, "Tanıtım modunda mesaj gönderilmez.", Toast.LENGTH_SHORT).show();
            return;
        }
        String text = messageInput.getText().toString().trim();
        if (text.length() < 3 || text.length() > 2000) {
            messageInput.setError("Mesaj 3–2000 karakter olmalı."); return;
        }
        if (firebaseAuth == null || firebaseAuth.getCurrentUser() == null) {
            Toast.makeText(this, "Paylaşmak için giriş yapmalısın.", Toast.LENGTH_SHORT).show(); return;
        }
        // Moderasyon: küfür filtresi ve susturma (gönderilmeden, telefonda).
        if (!ChatGuard.allow(this, messageInput, text)) return;
        publishingText = true; send.setEnabled(false);
        if (chatTyping != null) chatTyping.clear();
        long id;
        try {
            id = cloudRepository.createTextPost(text, activeType, sent -> runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                // Kart "Gönderiliyor…" etiketini bırakır; başarısızsa etiket kalır ve sonraki açılışta yeniden denenir.
                if ("MEYDAN".equals(currentSection)) loadFeed();
                if (!sent) Toast.makeText(this, "Mesaj henüz gönderilemedi. Bağlantı gelince yeniden denenecek.",
                        Toast.LENGTH_SHORT).show();
            }));
        }
        catch (RuntimeException error) { id = -1; }
        if (id > 0) {
            messageInput.setText(""); loadFeed();
        } else messageInput.setError("Mesaj kaydedilemedi.");
        send.postDelayed(() -> { publishingText = false; send.setEnabled(true); }, 600);
    }

    private void showMeydanTopicPicker() {
        final String[] labels = {
                "Genel",
                "Piyasa",
                "Hasat",
                "Hastalık",
                "Sulama",
                "Alım-Satım"
        };

        final String[] values = {
                "ALL",
                "MARKET",
                "HARVEST",
                "PEST",
                "IRRIGATION",
                "SALE"
        };

        int selected = 0;

        for (int i = 0;
             i < values.length;
             i++) {

            if (values[i].equals(
                    activeType
            )) {
                selected = i;
                break;
            }
        }

        final int checked =
                selected;

        AlertDialog dialog =
                new AlertDialog.Builder(this)
                        .setTitle("Mesaj konusu")
                        .setSingleChoiceItems(
                                labels,
                                checked,
                                (d, which) -> {
                                    activeType =
                                            values[which];

                                    styleCategories();
                                    updateChatSectionTitle();

                                    d.dismiss();

                                    loadFeed();
                                }
                        )
                        .setNegativeButton(
                                "Vazgeç",
                                null
                        )
                        .create();

        showDarkDialog(dialog);
    }

    /** Sohbet'in üstündeki bölge piyasası şeridi; dokununca Zeytin Ligi → Piyasa açılır. */
    private View buildMarketStrip() {
        marketStrip = row();
        marketStrip.setPadding(dp(14), dp(12), dp(10), dp(12));
        marketStrip.setBackground(round(GreenTheme.color(R.color.zd_surface), 16, BORDER));
        ImageView chart = new ImageView(this);
        chart.setImageResource(R.drawable.ic_op_chart);
        chart.setColorFilter(GREEN);
        marketStrip.addView(chart, new LinearLayout.LayoutParams(dp(20), dp(20)));
        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.setPadding(dp(12), 0, dp(8), 0);
        marketStripTitle = text("", 13, TEXT, true);
        marketStripTitle.setSingleLine(true);
        marketStripTitle.setEllipsize(TextUtils.TruncateAt.END);
        marketStripSubtitle = text("", 12, MUTED, false);
        marketStripSubtitle.setMaxLines(2);
        texts.addView(marketStripTitle);
        texts.addView(marketStripSubtitle);
        marketStrip.addView(texts, new LinearLayout.LayoutParams(0, -2, 1));
        ImageView chevron = new ImageView(this);
        chevron.setImageResource(R.drawable.ic_op_chevron);
        chevron.setColorFilter(GREEN);
        marketStrip.addView(chevron, new LinearLayout.LayoutParams(dp(18), dp(18)));
        marketStrip.setOnClickListener(v -> openMarketFromChat());
        applyMarketStrip(MeydanMarketStrip.loading(""));
        return marketStrip;
    }

    private void applyMarketStrip(MeydanMarketStrip state) {
        if (marketStrip == null) return;
        marketStripTitle.setText(state.title);
        marketStripSubtitle.setText(state.subtitle);
        marketStrip.setBackground(round(GreenTheme.color(R.color.zd_surface), 16,
                state.showsPrice ? GreenTheme.color(R.color.zd_green_mid_dim) : BORDER));
        marketStrip.setContentDescription(state.title + ". " + state.subtitle + ". Piyasayı aç");
    }

    private void openMarketFromChat() {
        showSection("REPORTS");
        if (reportsSectionCache != null) reportsSectionCache.openMarketTab();
    }

    /**
     * Kullanıcının bölgesi kendi elek kayıtlarından (Zeytin Ligi ile aynı kural) bulunur; fiyat ise
     * Supabase'teki bölge istatistiğinden gelir. Bölgede 5 üretici yoksa fiyat yazılmaz.
     */
    private void refreshMarketStrip() {
        if (marketStrip == null) return;
        if (TanitimModu.active(this)) {
            TanitimVerisi.LigBolge b = TanitimVerisi.ligBolgeler()[0];
            applyMarketStrip(MeydanMarketStrip.of(b.name, true, b.producers, true, b.price));
            return;
        }
        final int serial = ++marketStripSerial;
        FirebaseUser user = firebaseAuth == null ? null : firebaseAuth.getCurrentUser();
        final String uid = user == null ? "" : user.getUid();
        final int year = db.getActiveSeasonYear();
        final android.content.Context app = getApplicationContext();
        new Thread(() -> {
            String regionId = "", regionLabel = "";
            DatabaseHelper helper = new DatabaseHelper(app);
            try {
                ZeytinLeagueRepository.Result local = new ZeytinLeagueRepository().local(helper, year, uid);
                if (local.local != null) regionId = safe(local.local.region, "");
                for (ZeytinLeagueRepository.Region r : local.regions) {
                    if (r != null && regionId.equals(r.id) && r.name != null) regionLabel = r.name;
                }
            } catch (RuntimeException ignored) {
                // Yerel kayıt okunamazsa bölge bilinmiyor sayılır.
            } finally {
                helper.close();
            }
            final String ownRegion = regionId;
            final String label = "Bölge belirtilmemiş".equals(regionLabel) ? "" : regionLabel;
            runOnUiThread(() -> {
                if (serial != marketStripSerial || isFinishing() || marketStrip == null) return;
                if (label.isEmpty() || uid.isEmpty()) { applyMarketStrip(MeydanMarketStrip.of(label, true, 0, false, 0)); return; }
                applyMarketStrip(MeydanMarketStrip.loading(label));
                MarketCloudRepository cloud = new MarketCloudRepository(db, uid);
                if (!cloud.canUseCloud()) { applyMarketStrip(MeydanMarketStrip.of(label, false, 0, false, 0)); return; }
                cloud.loadLeagueRegions(year, "1 No", (regions, error) -> {
                    if (serial != marketStripSerial || isFinishing() || marketStrip == null) return;
                    if (error != null || regions == null) { applyMarketStrip(MeydanMarketStrip.of(label, false, 0, false, 0)); return; }
                    MarketCloudRepository.LeagueRegionStat own = null;
                    for (MarketCloudRepository.LeagueRegionStat r : regions) if (r != null && r.id.equals(ownRegion)) own = r;
                    applyMarketStrip(own == null
                            ? MeydanMarketStrip.of(label, true, 0, false, 0)
                            : MeydanMarketStrip.of(label, true, own.producerCount, own.published, own.averagePrice));
                });
            });
        }, "meydan-market").start();
    }

    private void loadFeed() {
        if (feedContainer == null
                || feedManager == null) {
            return;
        }

        feedContainer.removeAllViews();
        feedReplyPreviews.clear();
        if (TanitimModu.active(this)) { loadDemoFeed(); return; }
        if (firebaseAuth == null || firebaseAuth.getCurrentUser() == null) {
            feedContainer.addView(emptyCard("Meydan'a katıl", "Mesajları görmek ve yanıtlamak için giriş yapmalısın."));
            return;
        }


        if (socialBlocks == null || !socialBlocks.isCurrent()) return;

        // Moderatöre: onay ve şikâyet kuyruğu girişi (yetki sunucuda da denetlenir).
        if (ChatGuard.isModerator(this)) {
            TextView mod = text("🛡  Moderasyon kuyruğu  ›", 15, GREEN, true);
            mod.setGravity(Gravity.CENTER_VERTICAL);
            mod.setPadding(dp(16), 0, dp(16), 0);
            mod.setMinHeight(dp(48));
            mod.setBackground(round(CARD, 18, GREEN));
            mod.setContentDescription("Moderasyon kuyruğunu aç: onay bekleyen ve şikâyet edilen mesajlar");
            mod.setOnClickListener(v -> startActivity(new Intent(this, MeydanModerationActivity.class)));
            LinearLayout.LayoutParams mp = new LinearLayout.LayoutParams(-1, -2);
            mp.bottomMargin = dp(10);
            feedContainer.addView(mod, mp);
        }

        List<FeedManager.PostItem> source =
                feedManager.getLatestVisiblePosts(100, socialBlocks.blockedIds());

        List<FeedManager.PostItem> filtered =
                new ArrayList<>();

        if (source != null) {
            for (FeedManager.PostItem p : source) {

                if (p != null && !socialBlocks.blocked(p.userId)
                        && matchesType(
                        p,
                        activeType
                )) {
                    filtered.add(p);
                }
            }
        }

        if (filtered.isEmpty()) {
            LinearLayout empty =
                    verticalCard();

            empty.setGravity(
                    Gravity.CENTER
            );

            empty.setPadding(
                    dp(18),
                    dp(28),
                    dp(18),
                    dp(28)
            );

            TextView title =
                    text(
                            "Burada henüz konuşma yok",
                            17,
                            TEXT,
                            true
                    );

            title.setGravity(
                    Gravity.CENTER
            );

            empty.addView(title);

            TextView sub =
                    text(
                            "İlk mesajı sen yaz, Meydan hareketlensin.",
                            13,
                            MUTED,
                            false
                    );

            sub.setGravity(
                    Gravity.CENTER
            );

            sub.setPadding(
                    0,
                    dp(6),
                    0,
                    dp(12)
            );

            empty.addView(sub);

            TextView add =
                    text(
                            "Mesaj Yaz",
                            13,
                            Color.WHITE,
                            true
                    );

            add.setGravity(
                    Gravity.CENTER
            );

            add.setBackground(
                    round(
                            GREEN,
                            20,
                            Color.TRANSPARENT
                    )
            );

            add.setOnClickListener(v -> {
                if (messageInput != null) {
                    messageInput.requestFocus();
                }
            });

            empty.addView(
                    add,
                    new LinearLayout.LayoutParams(
                            dp(140),
                            dp(40)
                    )
            );

            feedContainer.addView(empty);

            return;
        }

        int count =
                Math.min(
                        filtered.size(),
                        50
                );

        loadFeedReplyPreviews(filtered.subList(0,count));
        for (int i = 0;
             i < count;
             i++) {

            feedContainer.addView(
                    buildPostCard(
                            filtered.get(i)
                    )
            );
        }
    }

    /**
     * Tanıtım Sohbeti: TanitimVerisi'ndeki uydurma mesajlar (gerçek kişi, gerçek mesaj yok). Kimlikleri eksi
     * sayıdır; açma, Faydalı, şikâyet ve yanıt buluta hiçbir şey yazmaz.
     */
    private void loadDemoFeed() {
        long now = System.currentTimeMillis();
        TanitimVerisi.SohbetMesaj[] all = TanitimVerisi.sohbet();
        for (int i = 0; i < all.length; i++) {
            TanitimVerisi.SohbetMesaj m = all[i];
            FeedManager.PostItem p = new FeedManager.PostItem();
            p.id = -(i + 1);
            p.userId = "tanitim-sohbet-" + (i + 1);
            p.userName = m.author;
            p.district = m.district;
            p.province = "Bursa";
            p.postType = m.type;
            p.content = m.text;
            p.commentCount = m.replies;
            p.usefulCount = m.useful;
            p.createdAt = now - m.minutesAgo * 60_000L;
            p.active = true;
            if (!matchesType(p, activeType)) continue;
            if (!m.reply.isEmpty()) {
                FeedReplyPreview r = new FeedReplyPreview();
                r.uid = "tanitim-yanit-" + (i + 1);
                r.name = m.replyAuthor;
                r.content = m.reply;
                r.createdAt = p.createdAt + 20 * 60_000L;
                r.cachedCount = m.replies;
                feedReplyPreviews.put(p.id, r);
            }
            feedContainer.addView(buildPostCard(p));
        }
    }

    private boolean matchesType(
            FeedManager.PostItem p,
            String type
    ) {
        if ("ALL".equals(type)) {
            return true;
        }

        String pt =
                p.postType == null
                        ? "GENERAL"
                        : p.postType.toUpperCase(
                        Locale.ROOT
                );

        if ("MARKET".equals(type)) {
            return "MARKET".equals(pt)
                    || (
                    p.realSale
                            && !"SALE".equals(pt)
            );
        }

        if ("PEST".equals(type)) {
            return "PEST".equals(pt)
                    || "SPRAY".equals(pt);
        }

        if ("SALE".equals(type)) {
            return "SALE".equals(pt)
                    || p.realSale;
        }

        return type.equals(pt);
    }

    /** One local aggregate for the visible posts; no per-post Firestore reads/listeners. */
    private void loadFeedReplyPreviews(List<FeedManager.PostItem> posts) {
        if(posts.isEmpty())return;
        StringBuilder marks=new StringBuilder(); String[] ids=new String[posts.size()];
        for(int i=0;i<posts.size();i++) { if(i>0)marks.append(',');marks.append('?');ids[i]=String.valueOf(posts.get(i).id); }
        String sql="SELECT * FROM post_comments WHERE is_active = 1 AND post_id IN ("+marks+") ORDER BY created_at DESC, cloud_id DESC";
        try(Cursor c=db.getReadableDatabase().rawQuery(sql,ids)) {
            while(c.moveToNext()) {
                String uid=CommentCloudRepository.string(c,"user_key");
                if(socialBlocks.blocked(uid))continue;
                long id=CommentCloudRepository.number(c,"post_id");
                FeedReplyPreview previous=feedReplyPreviews.get(id);
                if(previous!=null){previous.cachedCount++;continue;}
                FeedReplyPreview r=new FeedReplyPreview();
                r.cloudId=CommentCloudRepository.string(c,"cloud_id");
                r.uid=uid;r.name=CommentCloudRepository.string(c,"user_name");
                r.content=CommentCloudRepository.string(c,"content");r.parentId=CommentCloudRepository.string(c,"parent_comment_id");
                r.replyToName=socialBlocks.blocked(CommentCloudRepository.string(c,"reply_to_uid"))?"Önceki mesaj":CommentCloudRepository.string(c,"reply_to_name");
                r.createdAt=CommentCloudRepository.number(c,"created_at");r.cachedCount=1;
                feedReplyPreviews.put(id,r);
            }
        }
    }


    /** Sohbet mesaj kartı: yazar, metin, son yanıt önizlemesi, Faydalı ve Yanıtla. */
    private View buildPostCard(final FeedManager.PostItem p) {
        FeedReplyPreview preview = feedReplyPreviews.get(p.id);
        int count = socialBlocks.hasBlocks() ? (preview == null ? 0 : preview.cachedCount)
                : Math.max(Math.max(0, p.commentCount), preview == null ? 0 : preview.cachedCount);
        final String uid = safe(p.userId, "");
        final String name = safe(p.userName, "Üretici");
        int soft = GreenTheme.color(R.color.zd_text_soft);
        int surface = GreenTheme.color(R.color.zd_surface);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(16), dp(14), dp(12), dp(4));
        card.setBackground(round(CARD, 20, BORDER));
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-1, -2);
        cp.bottomMargin = dp(12);
        card.setLayoutParams(cp);

        LinearLayout header = row();
        header.addView(feedThreadAvatar(uid, name), new LinearLayout.LayoutParams(dp(40), dp(40)));
        LinearLayout identity = new LinearLayout(this);
        identity.setOrientation(LinearLayout.VERTICAL);
        identity.setPadding(dp(10), 0, dp(6), 0);
        // Eski "gerçek satış" onay işareti sunucuda doğrulanmadığı için gösterilmez.
        TextView author = text(name, 14, TEXT, true);
        author.setSingleLine(true);
        author.setEllipsize(TextUtils.TruncateAt.END);
        identity.addView(author);
        String when = p.createdAt > 0 ? feedThreadDate.format(new Date(p.createdAt)) : "";
        String meta = place(p).isEmpty() ? when : (when.isEmpty() ? place(p) : place(p) + " · " + when);
        boolean own = firebaseAuth != null && firebaseAuth.getCurrentUser() != null
                && uid.equals(firebaseAuth.getCurrentUser().getUid());
        // Kendi mesajı buluta henüz ulaşmadıysa (sync_state=1) diğer üreticiler onu görmüyor demektir.
        if (own && p.syncState == MeydanPostSync.PENDING) meta = meta.isEmpty() ? "Gönderiliyor…" : meta + " · Gönderiliyor…";
        // Yeni üyenin onay bekleyen mesajı: yalnız sahibi görür, etiketle.
        if (own && p.syncState != MeydanPostSync.PENDING) {
            String label = MeydanModeration.ownerLabel(ChatGuard.knownStatus(this, p.cloudId));
            if (!label.isEmpty()) meta = meta.isEmpty() ? "⏳ " + label : meta + " · ⏳ " + label;
        }
        TextView metadata = text(meta, 12, MUTED, false);
        metadata.setSingleLine(true);
        metadata.setEllipsize(TextUtils.TruncateAt.END);
        identity.addView(metadata);
        header.addView(identity, new LinearLayout.LayoutParams(0, -2, 1));
        TextView tag = text(feedThreadCategory(p.postType), 11, soft, true);
        tag.setPadding(dp(9), dp(3), dp(9), dp(3));
        tag.setBackground(round(surface, 10, BORDER));
        header.addView(tag);
        if (p.id >= 0 && SocialReportManager.canReport(uid)) {   // tanıtım mesajı (eksi id) şikâyet edilmez
            ImageView menu = new ImageView(this);
            menu.setImageResource(R.drawable.ic_op_more);
            menu.setColorFilter(MUTED);
            menu.setPadding(dp(10), dp(10), dp(10), dp(10));
            menu.setContentDescription("Şikâyet seçenekleri");
            menu.setOnClickListener(v -> {
                String postCloudId = db.getPostCloudId(p.id);
                new android.app.AlertDialog.Builder(this).setItems(new String[]{"Şikâyet Et","Kullanıcıyı Şikâyet Et","Kullanıcıyı Engelle"},(dialog,index) -> {
                    if(index==2)SocialBlockUi.confirm(this,socialBlocks,uid,name,place(p),false);
                    else SocialReportManager.showReasons(this,"POST",postCloudId,postCloudId,uid,index==1);
                }).setNegativeButton("Vazgeç",null).show();
            });
            header.addView(menu, new LinearLayout.LayoutParams(dp(40), dp(40)));
        }
        card.addView(header);

        TextView body = text(safe(p.content, ""), 15, TEXT, false);
        body.setLineSpacing(dp(2), 1f);
        body.setMaxLines(5);
        body.setEllipsize(TextUtils.TruncateAt.END);
        body.setPadding(0, dp(10), dp(4), 0);
        body.setOnClickListener(v -> openFeedThread(p.id, "", false));
        card.addView(body);

        if (preview != null) {
            LinearLayout reply = row();
            reply.setGravity(Gravity.TOP);
            reply.setPadding(dp(10), dp(8), dp(10), dp(8));
            reply.setBackground(round(surface, 12, surface));
            ImageView arrow = new ImageView(this);
            arrow.setImageResource(R.drawable.ic_op_reply);
            arrow.setColorFilter(MUTED);
            reply.addView(arrow, new LinearLayout.LayoutParams(dp(14), dp(14)));
            android.text.SpannableStringBuilder line = new android.text.SpannableStringBuilder();
            String who = safe(preview.name, "Üretici");
            line.append(who);
            line.setSpan(new android.text.style.StyleSpan(Typeface.BOLD), 0, who.length(), 0);
            line.append(" ").append(safe(preview.content, ""));
            if (preview.createdAt > 0) line.append(" · ").append(feedThreadClock.format(new Date(preview.createdAt)));
            TextView replyText = text("", 12, soft, false);
            replyText.setText(line);
            replyText.setMaxLines(2);
            replyText.setEllipsize(TextUtils.TruncateAt.END);
            replyText.setPadding(dp(8), 0, 0, 0);
            reply.addView(replyText, new LinearLayout.LayoutParams(0, -2, 1));
            reply.setOnClickListener(v -> openFeedThread(p.id, "", false));
            LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(-1, -2);
            rp.topMargin = dp(10);
            rp.rightMargin = dp(4);
            card.addView(reply, rp);
        }

        View divider = new View(this);
        divider.setBackgroundColor(BORDER);
        LinearLayout.LayoutParams dp1 = new LinearLayout.LayoutParams(-1, dp(1));
        dp1.topMargin = dp(12);
        dp1.rightMargin = dp(4);
        card.addView(divider, dp1);

        LinearLayout actions = row();
        TextView useful = meydanAction("Faydalı", R.drawable.ic_op_heart);
        if (reactionManager != null && p.id >= 0) reactionManager.setupReactionButton(useful, p.id, currentUserKey());
        actions.addView(useful, new LinearLayout.LayoutParams(-2, dp(44)));
        TextView replyAction = meydanAction(count > 0 ? "Yanıtla · " + count : "Yanıtla", R.drawable.ic_op_reply);
        replyAction.setContentDescription(count > 0 ? "Yanıtla, " + count + " yanıt" : "Yanıtla");
        replyAction.setOnClickListener(v -> openFeedThread(p.id, "", true));
        LinearLayout.LayoutParams ap = new LinearLayout.LayoutParams(-2, dp(44));
        ap.leftMargin = dp(18);
        actions.addView(replyAction, ap);
        card.addView(actions);
        card.setOnClickListener(v -> openFeedThread(p.id, "", false));
        return card;
    }

    private TextView meydanAction(String label, int icon) {
        int soft = GreenTheme.color(R.color.zd_text_soft);
        TextView t = text(label, 13, soft, false);
        t.setGravity(Gravity.CENTER_VERTICAL);
        android.graphics.drawable.Drawable d = getDrawable(icon);
        if (d != null) {
            d = d.mutate();
            d.setTint(soft);
            d.setBounds(0, 0, dp(16), dp(16));
            t.setCompoundDrawablesRelative(d, null, null, null);
            t.setCompoundDrawablePadding(dp(6));
        }
        return t;
    }

    private View feedThreadAvatar(String uid,String name) {
        FrameLayout frame=new FrameLayout(this);
        frame.addView(circle(initials(name),12,GREEN_SOFT,TEXT),new FrameLayout.LayoutParams(-1,-1));
        FirebaseUser user=firebaseAuth==null?null:firebaseAuth.getCurrentUser();
        if(user!=null&&user.getUid().equals(uid)) {
            android.content.SharedPreferences prefs=getSharedPreferences("zeytin_profile_prefs",MODE_PRIVATE);
            String mode=prefs.getString("photo_mode_"+uid,"AUTO"),uri="";
            if(!"DEFAULT".equals(mode)) {
                if("AUTO".equals(mode)||"CUSTOM".equals(mode))uri=prefs.getString("custom_photo_uri_"+uid,"");
                if(TextUtils.isEmpty(uri)&&user.getPhotoUrl()!=null)uri=user.getPhotoUrl().toString();
                if(!TextUtils.isEmpty(uri)) {
                    ImageView photo=new ImageView(this);frame.addView(photo,new FrameLayout.LayoutParams(-1,-1));
                    Glide.with(this).load(uri).circleCrop().into(photo);
                }
            }
        }
        return frame;
    }
    private String feedThreadCategory(String type) {
        switch(safe(type,"GENERAL").toUpperCase(Locale.ROOT)) {
            case "MARKET":return "#PİYASA";
            case "HARVEST":return "#HASAT";
            case "PEST":case "SPRAY":return "#HASTALIK";
            case "IRRIGATION":return "#SULAMA";
            case "SALE":return "#ALIM-SATIM";
            case "QUESTION":return "#SORU";
            case "FERTILIZER":return "#GÜBRELEME";
            case "GARDEN":return "#BAHÇEM";
            default:return "#GENEL";
        }
    }
    private void openFeedThread(long postId,String parentId,boolean focus) {
        if (postId < 0) {   // tanıtım mesajı: gerçek yanıt ekranı açılmaz
            Toast.makeText(this, "Tanıtım mesajı", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent intent=new Intent(this,PostRepliesActivity.class).putExtra("post_id",postId)
            .putExtra("focus_composer",focus);
        if(!TextUtils.isEmpty(parentId))intent.putExtra("reply_parent_cloud_id",parentId);
        startActivity(intent);
    }

    private int countRegionToday(
            List<FeedManager.PostItem> source,
            String district,
            long cutoff
    ) {
        int count = 0;

        if (source == null
                || TextUtils.isEmpty(
                district
        )) {
            return 0;
        }

        for (FeedManager.PostItem item : source) {

            if (item == null) {
                continue;
            }

            if (item.createdAt < cutoff) {
                continue;
            }

            if (
                    district.equalsIgnoreCase(
                            safe(
                                    item.district,
                                    ""
                            )
                    )
            ) {
                count++;
            }
        }

        return count;
    }

    private boolean isQuestionLike(
            FeedManager.PostItem p
    ) {
        if (p == null) {
            return false;
        }

        String type =
                p.postType == null
                        ? ""
                        : p.postType
                        .toUpperCase(
                                Locale.ROOT
                        );

        if ("QUESTION".equals(type)) {
            return true;
        }

        String content =
                safe(
                        p.content,
                        ""
                ).toLowerCase(
                        new Locale(
                                "tr",
                                "TR"
                        )
                );

        return content.contains("?")
                || content.contains("var mı")
                || content.contains("bilen var")
                || content.contains("ne durumda")
                || content.contains("kaç para")
                || content.contains("ne oldu")
                || content.contains("ne öner")
                || content.contains("başladı mı")
                || content.contains("gören var");
    }


    // =========================================================
    // ANA SAYFA
    // =========================================================

    /**
     * Yağhane Sıram kartı (ana ekran): takip edilen sıra varsa fabrika + sıra no + önünde/tahmin gösterir;
     * durumu arka planda SiraBulut'tan çeker. Takip edilen token yoksa null döner (kart hiç çıkmaz).
     * Sıra bittiyse/ulaşılamazsa kart kendini kaldırır. Dokununca SiramActivity (detay) açılır.
     */
    /**
     * Son bilinen sıra durumu (süreç boyunca bellekte). Ana ekrana dönünce kart bununla ANINDA tam boyda çizilir;
     * arkadan gelen güncel durum yalnız yazıları değiştirir. Yoksa kart "yükleniyor"dan büyüyüp altını iterdi.
     */
    private static volatile SiraDurumu sonSiraDurumu;
    private static volatile String sonSiraToken;

    private View siramKart() {
        final SiraDefteri defteri = new SiraDefteri(new SiraDepo(this));
        final java.util.List<String> tokenlar = defteri.tokenlar();
        if (tokenlar.isEmpty()) {
            return null;
        }
        // Kart hangi sırayı gösteriyorsa ona gider; arka planda ilk AKTİF sıra bulununca güncellenir.
        final String[] secili = {tokenlar.get(0)};

        final LinearLayout kart = new LinearLayout(this);
        kart.setOrientation(LinearLayout.VERTICAL);
        kart.setBackground(round(CARD, 18, BORDER));
        kart.setPadding(dp(16), dp(14), dp(16), dp(14));
        kart.setOnClickListener(v -> startActivity(
                new Intent(this, SiramActivity.class).putExtra(SiramActivity.EXTRA_TOKEN, secili[0])));

        LinearLayout ust = new LinearLayout(this);
        ust.setOrientation(LinearLayout.HORIZONTAL);
        ust.setGravity(Gravity.CENTER_VERTICAL);
        TextView baslik = text("ZEYTİNYAĞI SIRA SİSTEMİ", 12, GREEN, true);
        baslik.setSingleLine(true);
        baslik.setEllipsize(TextUtils.TruncateAt.END);
        ust.addView(baslik, new LinearLayout.LayoutParams(0, -2, 1f));
        ust.addView(text("Detay ›", 13, GREEN, true));
        kart.addView(ust);

        final TextView fabrika = text("Sıran yükleniyor…", 15, MUTED, true);
        fabrika.setPadding(0, dp(8), 0, 0);
        kart.addView(fabrika);

        // Tartım satırı baştan yerinde durur (boşsa gizli); sonradan eklenip kartı büyütmez.
        final TextView tartim = text("", 13, MUTED, false);
        tartim.setPadding(0, dp(2), 0, 0);
        tartim.setVisibility(View.GONE);
        kart.addView(tartim);

        final LinearLayout alt = new LinearLayout(this);
        alt.setOrientation(LinearLayout.HORIZONTAL);
        alt.setGravity(Gravity.CENTER_VERTICAL);
        alt.setPadding(0, dp(10), 0, 0);
        final TextView noYazi = text("", 34, TEXT, true);
        alt.addView(noYazi, new LinearLayout.LayoutParams(-2, -2));
        final LinearLayout sag = new LinearLayout(this);
        sag.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams sagP = new LinearLayout.LayoutParams(0, -2, 1f);
        sagP.setMargins(dp(14), 0, 0, 0);
        alt.addView(sag, sagP);
        kart.addView(alt);

        // Son bilinen durum bu defterdeki bir sıraya aitse kartı hemen onunla doldur (sıçrama yok).
        final SiraDurumu onceki = sonSiraDurumu;
        final String oncekiToken = sonSiraToken;
        if (onceki != null && oncekiToken != null && tokenlar.contains(oncekiToken)) {
            secili[0] = oncekiToken;
            siramKartiDoldur(kart, fabrika, tartim, noYazi, sag, onceki);
        }

        new Thread(() -> {
            // Defterdeki sıraları sırayla yokla: bitmiş/iptal ya da sunucuda olmayan (404, süresi dolmuş) sıralar
            // silinir; ilk aktif sıra kartta gösterilir. Ağ hatasında hiçbir şey silinmez.
            // Bitmiş sıra hemen silinmez: çıkan yağ yazılınca çiftçi sonucu karttan görsün (SiraSonuc ömrü kadar).
            // Aktif sıra varsa o öne geçer; yoksa ilk bitmiş sıranın sonucu gösterilir.
            SiraDurumu bulunan = null;
            String bulunanToken = null;
            SiraDurumu biten = null;
            String bitenToken = null;
            boolean agHatasi = false;
            long simdi = System.currentTimeMillis();
            for (String t : tokenlar) {
                int[] kod = {0};
                SiraDurumu x = SiraBulut.durum(t, kod);
                if (x != null && x.durum.equals("bitti")) {
                    long ilk = SiraSonucDepo.ilkGorulme(this, t, simdi);
                    if (!SiraSonuc.tutulsunMu(ilk, simdi, x.yagKg != null)) {
                        defteri.sil(t);
                        SiraSonucDepo.unut(this, t);
                    } else if (biten == null) {
                        biten = x;
                        bitenToken = t;
                    }
                    continue;
                }
                if (x != null && x.tamam()) {
                    defteri.sil(t);
                    continue;
                }
                if (x == null) {
                    if (kod[0] == 404 || kod[0] == 410) {
                        defteri.sil(t);
                        SiraSonucDepo.unut(this, t);
                    } else {
                        agHatasi = true;
                    }
                    continue;
                }
                bulunan = x;
                bulunanToken = t;
                break;
            }
            if (bulunan == null && biten != null) {
                bulunan = biten;
                bulunanToken = bitenToken;
            }
            final SiraDurumu d = bulunan;
            final String dToken = bulunanToken;
            final boolean cevrimdisi = agHatasi;
            if (d != null) {
                sonSiraDurumu = d;
                sonSiraToken = dToken;
            } else if (!cevrimdisi) {
                sonSiraDurumu = null;
                sonSiraToken = null;
            }
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) {
                    return;
                }
                if (d == null) {
                    if (cevrimdisi) {
                        // Önceki durum gösteriliyorsa onu bırak; hiç yoksa uyar.
                        if (onceki == null) {
                            fabrika.setText("Sıran yüklenemedi · bağlantını kontrol et");
                        }
                        return;
                    }
                    // Aktif sıra kalmadı: kartın yerine "Sıra ekle" girişi gelsin (ekran boş kalmasın).
                    siramKartiniDegistir(kart);
                    return;
                }
                secili[0] = dToken;
                siramKartiDoldur(kart, fabrika, tartim, noYazi, sag, d);
                View serit = kart.getRootView().findViewWithTag(SERIT_ETIKETI);
                if (serit != null) {
                    serit.setVisibility(d.durum.equals("bitti") ? View.VISIBLE : View.GONE);
                }
            });
        }, "zd-siram-kart").start();
        return kart;
    }

    /** Sıram kartının içini verilen durumla doldurur (yeniden çağrılabilir: önce sağ sütunu temizler). */
    private void siramKartiDoldur(LinearLayout kart, TextView fabrika, TextView tartim, TextView noYazi,
                                  LinearLayout sag, SiraDurumu d) {
        final int AMBER = GreenTheme.color(R.color.zd_warning);
        fabrika.setText(d.fabrika);
        fabrika.setTextColor(TEXT);
        // Tartım (fabrikanın kantarı): çiftçi evdeyken kaç kilo geldiğini karttan görür.
        if (d.tartimMetni().isEmpty()) {
            tartim.setVisibility(View.GONE);
        } else {
            tartim.setText("Tartım: " + d.tartimMetni());
            tartim.setVisibility(View.VISIBLE);
        }

        if (d.durum.equals("bitti")) {
            siramSonucuDoldur(kart, noYazi, sag, d);
            return;
        }

        boolean sende = d.adim() == SiraDurumu.ADIM_ISLENIYOR;
        boolean siradaki = "sirada".equals(d.durum) && d.onunde == 0;
        // Büyük rakam: önünde kaç kişi (fiş no "11." yanıltıyordu). Sıradaki/sıra sende'de rakam yok, rozet konuşur.
        if (sende || siradaki || d.onunde <= 0) {
            noYazi.setVisibility(View.GONE);
        } else {
            noYazi.setText(String.valueOf(d.onunde));
            noYazi.setVisibility(View.VISIBLE);
        }

        String rozet;
        int rozetBg;
        int rozetFg;
        if (sende) {
            rozet = "Sıra sende";
            rozetBg = GREEN;
            rozetFg = Color.WHITE;
        } else if (siradaki) {
            rozet = "Sıradaki sensin";
            rozetBg = AMBER;
            rozetFg = Color.WHITE;
        } else {
            rozet = "Sırada";
            rozetBg = GREEN_SOFT;
            rozetFg = GREEN;
        }
        sag.removeAllViews();
        TextView pill = text(rozet, 13, rozetFg, true);
        pill.setPadding(dp(10), dp(4), dp(10), dp(4));
        pill.setBackground(round(rozetBg, 999, rozetBg));
        LinearLayout pillWrap = new LinearLayout(this);
        pillWrap.addView(pill, new LinearLayout.LayoutParams(-2, -2));
        sag.addView(pillWrap);

        String bilgi;
        if (sende) {
            bilgi = "Zeytinin işleniyor";
        } else if (siradaki) {
            bilgi = "Hazırlan, birazdan başlıyor";
        } else {
            bilgi = d.onunde > 0 ? "kişi önünde" : "";
        }
        if (d.durakli()) {
            bilgi = (bilgi.isEmpty() ? "" : bilgi + " · ") + "Fabrikada kısa ara";
        } else if (!sende && !d.gosterilenTahmin().isEmpty()) {
            bilgi = (bilgi.isEmpty() ? "" : bilgi + " · ") + d.gosterilenTahmin();
        }
        if (!d.kod.isEmpty()) {
            bilgi = (bilgi.isEmpty() ? "" : bilgi + " · ") + "Kod " + d.kod;
        }
        if (!bilgi.isEmpty()) {
            TextView b = text(bilgi, 13, MUTED, false);
            b.setPadding(0, dp(4), 0, 0);
            sag.addView(b);
        }
        if (sende || siradaki) {
            kart.setBackground(round(GREEN_SOFT, 18, GREEN));
            noYazi.setTextColor(GREEN);
        } else {
            kart.setBackground(round(CARD, 18, BORDER));
            noYazi.setTextColor(TEXT);
        }
    }

    /**
     * Sıkım bitti: büyük yazı çıkan yağ ("150 lt"), altında randıman. Operatör yağı henüz yazmadıysa
     * "Yağ tartılıyor" der; yazınca bir sonraki yenilemede kilo görünür.
     */
    private void siramSonucuDoldur(LinearLayout kart, TextView noYazi, LinearLayout sag, SiraDurumu d) {
        sag.removeAllViews();
        String yag = d.yagKisaMetni();
        if (yag.isEmpty()) {
            noYazi.setVisibility(View.GONE);
        } else {
            noYazi.setText(yag);
            noYazi.setTextColor(GREEN);
            noYazi.setVisibility(View.VISIBLE);
        }
        String rozet = yag.isEmpty() ? "Sıkım bitti" : d.teslimEdildi() ? "Teslim edildi" : "Yağın hazır";
        TextView pill = text(rozet, 13, Color.WHITE, true);
        pill.setPadding(dp(10), dp(4), dp(10), dp(4));
        pill.setBackground(round(GREEN, 999, GREEN));
        LinearLayout pillWrap = new LinearLayout(this);
        pillWrap.addView(pill, new LinearLayout.LayoutParams(-2, -2));
        sag.addView(pillWrap);

        String bilgi;
        if (yag.isEmpty()) {
            bilgi = "Yağ tartılıyor · operatör yazınca burada görünür";
        } else if (!d.randimanMetni().isEmpty()) {
            bilgi = "yağ çıktı · " + d.randimanMetni();
        } else {
            bilgi = "yağ çıktı";
        }
        if (!yag.isEmpty() && !d.kalanMetni().isEmpty()) {
            bilgi = bilgi + " · size kalan " + d.kalanMetni();
        }
        if (!yag.isEmpty() && !d.asitMetni().isEmpty()) {
            bilgi = bilgi + " · asit " + d.asitMetni();
        }
        if (!d.kod.isEmpty()) {
            bilgi = bilgi + " · Kod " + d.kod;
        }
        TextView b = text(bilgi, 13, MUTED, false);
        b.setPadding(0, dp(4), 0, 0);
        sag.addView(b);
        kart.setBackground(round(GREEN_SOFT, 18, GREEN));
    }

    /** Takip edilen sıra yokken gösterilen düşük öncelikli "+Sıra ekle" kartı (hero'dan sonra, alt sırada). */
    /** Aktif sıra kalmadığında kartı, mevsimde şeritle, mevsim dışında "Sıra ekle" kartıyla değiştirir. */
    private void siramKartiniDegistir(View kart) {
        if (!(kart.getParent() instanceof android.view.ViewGroup)) {
            return;
        }
        android.view.ViewGroup ebeveyn = (android.view.ViewGroup) kart.getParent();
        int yer = ebeveyn.indexOfChild(kart);
        android.view.ViewGroup.LayoutParams lp = kart.getLayoutParams();
        ebeveyn.removeView(kart);
        try {
            // Hero'da gizli bekleyen şerit varsa onu aç (aynı şerit iki kez görünmesin); yoksa yerine kart koy.
            View gizliSerit = ebeveyn.getRootView().findViewWithTag(SERIT_ETIKETI);
            if (gizliSerit != null) {
                gizliSerit.setVisibility(View.VISIBLE);
                return;
            }
            View yedek = yaghaneMevsimiSimdi() ? siramSeritKart() : siramEkleKart();
            ebeveyn.addView(yedek, yer, lp);
        } catch (RuntimeException ignored) {
        }
    }

    private static final String SERIT_ETIKETI = "zd_sira_serit";
    private static final String SIRAM_KART_ETIKETI = "zd_siram_kart";

    /** Takip edilen bir yağhane sırası var mı (hata olursa yok sayılır). */
    private boolean siraTakipVar() {
        try {
            return !new SiraDefteri(new SiraDepo(this)).tokenlar().isEmpty();
        } catch (RuntimeException e) {
            return false;
        }
    }

    /**
     * "Sıra ekle" şeridi görünsün mü: takip edilen sıra yoksa ya da kartta yalnız bitmiş bir sıranın sonucu
     * duruyorsa (yağını almış çiftçi yeni sıra ekleyebilsin). Aktif sıra varken gizli.
     */
    private boolean seritGorunsun() {
        if (!siraTakipVar()) {
            return true;
        }
        SiraDurumu son = sonSiraDurumu;
        return son != null && "bitti".equals(son.durum);
    }

    /** Bu ay yağhane mevsimi mi (Ekim–Şubat). */
    private boolean yaghaneMevsimiSimdi() {
        int ay = java.util.Calendar.getInstance().get(java.util.Calendar.MONTH) + 1;
        return SiraMevsim.yaghaneMevsimi(ay);
    }

    /**
     * Mevsimde, takip edilen sıra yokken ana ekranın üstünde (bahçe seçicinin altında) duran kısa, belirgin şerit.
     * Tamamına dokununca sıra ekleme açılır.
     */
    private View siramSeritKart() {
        LinearLayout serit = new LinearLayout(this);
        serit.setOrientation(LinearLayout.HORIZONTAL);
        serit.setGravity(Gravity.CENTER_VERTICAL);
        serit.setBackground(round(NAV_ACTIVE, 18, GREEN));
        serit.setPadding(dp(16), dp(12), dp(12), dp(12));
        serit.setContentDescription("Yağhaneye zeytin götürdüysen sıranı ekle");

        LinearLayout yazilar = new LinearLayout(this);
        yazilar.setOrientation(LinearLayout.VERTICAL);
        TextView baslik = text("Yağhaneye zeytin mi götürdün?", 15, TEXT, true);
        yazilar.addView(baslik);
        TextView alt = text("Sıranı ekle, yaklaşınca haber verelim.", 13, MUTED, false);
        alt.setPadding(0, dp(2), 0, 0);
        yazilar.addView(alt);
        serit.addView(yazilar, new LinearLayout.LayoutParams(0, -2, 1));

        TextView dugme = text("+ Sıra ekle", 14, BG, true);
        dugme.setBackground(round(GREEN, 14, GREEN));
        dugme.setPadding(dp(14), dp(9), dp(14), dp(9));
        dugme.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        LinearLayout.LayoutParams dp1 = new LinearLayout.LayoutParams(-2, -2);
        dp1.leftMargin = dp(10);
        serit.addView(dugme, dp1);

        serit.setOnClickListener(v -> startActivity(new Intent(this, SiraEkleActivity.class)));
        return serit;
    }

    private View siramEkleKart() {
        final LinearLayout kart = new LinearLayout(this);
        kart.setOrientation(LinearLayout.VERTICAL);
        kart.setBackground(round(CARD, 18, BORDER));
        kart.setPadding(dp(16), dp(14), dp(16), dp(14));
        kart.addView(text("ZEYTİNYAĞI SIRA SİSTEMİ", 12, GREEN, true));
        TextView bos = text("Yağhaneye zeytin götürdüysen sıranı ekle; sıran yaklaşınca telefonuna haber veririz.", 14, MUTED, false);
        bos.setPadding(0, dp(6), 0, dp(10));
        kart.addView(bos);
        TextView ekle = text("+ Sıra ekle", 15, GREEN, true);
        ekle.setOnClickListener(v -> startActivity(new Intent(this, SiraEkleActivity.class)));
        kart.addView(ekle);
        return kart;
    }

    private View buildHomeSection() {
        ScrollView scroll = scroll();

        LinearLayout body = pageBody();

        body.setPadding(
                0,
                0,
                0,
                dp(96)
        );

        scroll.addView(body);

        HomeGardenSnapshot garden =
                loadHomeGardenSnapshot();

        final TodayState today =
                loadTodayState(garden);

        activeTodayState = today;

        final View hero =
                buildHomeHero(
                        garden,
                        today
                );

        if (TanitimModu.active(this)) {
            LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(-1, -2);
            tp.setMargins(dp(16), dp(8), dp(16), 0);
            body.addView(tanitimBanner(), tp);
        }

        // İkisi de (üretici + tezgâhçı): üstte Bahçe / Tezgâh geçişi.
        if (UserRole.BOTH.equals(RoleActivity.role(this))) {
            LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(-1, -2);
            sp.setMargins(dp(16), dp(10), dp(16), 0);
            body.addView(homeRoleSwitch(), sp);
        }

        // Yağhane Sıram: aktif sıra varsa kart zeytin takviminin altında; yoksa mevsimde şerit (bahçe seçicinin
        // altında), mevsim dışında "+Sıra ekle" kartı hero'dan sonra. Tamamı korumalı.
        boolean siraVar = false;
        try {
            siraVar = !new SiraDefteri(new SiraDepo(this)).tokenlar().isEmpty();
        } catch (RuntimeException ignored) {
        }
        body.addView(hero);

        // Aktif sıra kartı: zeytin takviminin hemen altında (hava kartından önce). Hero önbellekten yeniden
        // kullanılabildiği için önceki kart etiketiyle bulunup kaldırılır, yenisi takvimin arkasına konur.
        try {
            View eskiKart = hero.findViewWithTag(SIRAM_KART_ETIKETI);
            if (eskiKart != null && eskiKart.getParent() instanceof android.view.ViewGroup) {
                ((android.view.ViewGroup) eskiKart.getParent()).removeView(eskiKart);
            }
            if (siraVar) {
                View siram = siramKart();
                View takvim = hero.findViewWithTag(TanecikTour.TAG_TAKVIM);
                if (siram != null && takvim != null && takvim.getParent() instanceof android.view.ViewGroup) {
                    siram.setTag(SIRAM_KART_ETIKETI);
                    android.view.ViewGroup kap = (android.view.ViewGroup) takvim.getParent();
                    kap.addView(siram, kap.indexOfChild(takvim) + 1, homeCardParams(14));
                }
            }
        } catch (RuntimeException ignored) {
        }
        // Önbellekten gelen hero'daki şerit: takip edilen sıra varsa gizli, yoksa görünür.
        View serit = hero.findViewWithTag(SERIT_ETIKETI);
        if (serit != null) {
            serit.setVisibility(seritGorunsun() ? View.VISIBLE : View.GONE);
        }

        // Mevsimde boş kart zaten üstte şerit olarak duruyor; aşağıda ikinci kez gösterme.
        if (!siraVar && !yaghaneMevsimiSimdi()) {
            try {
                LinearLayout.LayoutParams siramP = new LinearLayout.LayoutParams(-1, -2);
                siramP.setMargins(dp(16), dp(12), dp(16), 0);
                body.addView(siramEkleKart(), siramP);
            } catch (RuntimeException ignored) {
            }
        }

        // "Bugünün eleği" kartı ana ekrandan kaldırıldı (Elek sekmesi aynı işi yapıyor; ana ekran sadeleşti).

        View leagueCard = buildHomeLeagueCard();
        LinearLayout.LayoutParams lcp = new LinearLayout.LayoutParams(-1, -2);
        lcp.setMargins(dp(16), dp(12), dp(16), 0);
        body.addView(leagueCard, lcp);

        final HomeWeatherState weatherState =
                homeWeather;

        today.openWeather =
                () -> {
                    int offset = 0;

                    if (weatherState != null
                            && weatherState.weatherCard != null) {
                        if (weatherState.expandForecast != null) {
                            weatherState.expandForecast.run();
                        }

                        offset = weatherState.weatherCard.getTop();
                    }

                    scroll.smoothScrollTo(
                            0,
                            hero.getTop() + offset
                    );
                };

        LinearLayout titleRow = row();

        TextView todayTitle =
                text(
                        "Bugün yapılacaklar",
                        20,
                        TEXT,
                        true
                );

        titleRow.addView(
                todayTitle,
                new LinearLayout.LayoutParams(
                        0,
                        -2,
                        1
                )
        );

        TextView all =
                text(
                        today.scope.garden > 0
                                ? "Bahçeyi Aç  ›"
                                : "Bahçe Ekle  ›",
                        13,
                        MUTED,
                        true
                );

        all.setGravity(
                Gravity.CENTER_VERTICAL
                        | Gravity.RIGHT
        );

        all.setOnClickListener(v -> {
            if (!isTodayCurrent(today)) {
                return;
            }

            Intent i =
                    new Intent(
                            this,
                            today.scope.garden > 0
                                    ? GardenDetailActivity.class
                                    : AddGardenActivity.class
                    );

            if (today.scope.garden > 0) {
                i.putExtra(
                        "garden_id",
                        today.scope.garden
                );
            }

            startActivity(i);
        });

        titleRow.addView(
                all,
                new LinearLayout.LayoutParams(
                        -2,
                        dp(40)
                )
        );

        LinearLayout.LayoutParams trp =
                new LinearLayout.LayoutParams(
                        -1,
                        -2
                );

        trp.setMargins(
                dp(16),
                dp(14),
                dp(16),
                dp(6)
        );

        body.addView(
                titleRow,
                trp
        );

        View todayCard =
                today.container;

        renderTodayRecommendations(today);

        LinearLayout.LayoutParams tcp =
                new LinearLayout.LayoutParams(
                        -1,
                        -2
                );

        tcp.setMargins(
                dp(16),
                0,
                dp(16),
                0
        );

        body.addView(
                todayCard,
                tcp
        );

        body.addView(
                buildHomeAssistantChips()
        );

        // Alt bölüm: hızlı işlemler, Bu Sezon, Senin elek fiyatların (HomeLowerSections)
        new HomeLowerSections(this).addTo(
                body,
                HomeSummaryModel.season(db.getSeasonHarvestKgWithElek(),
                        db.getTotalExpenses(), db.getTotalSalesRevenue()),
                HomeSummaryModel.withData(loadOwnGradePrices()),
                homeRegionPrices(garden),
                new HomeLowerSections.Actions() {
                    @Override public void operation(String type) { openOperationForGarden(type, garden.id); }
                    @Override public void harvest() { openHarvestForGarden(garden.id); }
                    @Override public void elek() {
                        Intent i = new Intent(ProducerFeedActivity.this, ElekActivity.class);
                        if (garden.id > 0) i.putExtra("garden_id", garden.id);
                        startActivity(i);
                    }
                    @Override public void sale() {
                        Intent i = new Intent(ProducerFeedActivity.this, SaleActivity.class);
                        if (garden.id > 0) i.putExtra("garden_id", (long) garden.id);
                        startActivity(i);
                    }
                    @Override public void seasonReport() { showSection("REPORTS"); openSeasonReport(); }
                    @Override public void market() { showSection("MARKET"); }
                    @Override public void marketGrade(String grade) {
                        showSection("REPORTS");
                        if (reportsSectionCache != null) reportsSectionCache.openMarketTab(grade);
                    }
                    @Override public void salesList() { showSeasonSales(); }
                });

        return scroll;
    }

    // =========================================================
    // ANA SAYFA ÜST BÖLÜM (Saha Defteri)
    // Selamlama, bahçe seçici, zeytin takvimi ve hava kartı.
    // Hava önbelleği/yenileme mantığı önceki hero ile aynıdır.
    // =========================================================

    /** Bahçe | Tezgâh geçişi (yalnız "ikisi de" kullanım şeklinde). */
    private View homeRoleSwitch() {
        LinearLayout seg = new LinearLayout(this);
        seg.setPadding(dp(4), dp(4), dp(4), dp(4));
        seg.setBackground(round(CARD, 16, BORDER));
        TextView garden = text("Bahçe", 15, BG, true);
        garden.setGravity(Gravity.CENTER);
        garden.setBackground(round(GREEN, 12, Color.TRANSPARENT));
        garden.setContentDescription("Bahçe, seçili");
        seg.addView(garden, new LinearLayout.LayoutParams(0, dp(40), 1));
        TextView tez = text("Tezgâh", 15, MUTED, true);
        tez.setGravity(Gravity.CENTER);
        tez.setContentDescription("Tezgâh ekranına geç");
        tez.setOnClickListener(v -> {
            RoleActivity.setLastView(this, UserRole.VIEW_TEZGAH);
            startActivity(new Intent(this, TezgahHomeActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
            finish();
        });
        seg.addView(tez, new LinearLayout.LayoutParams(0, dp(40), 1));
        return seg;
    }

    /**
     * "Bugünün eleği" kartı: bugün yazıldıysa kilo ve tutar, yazılmadıysa "Eleği yaz" ve "Defterden oku";
     * altında son 3 elek kaydı. Hasat döneminde (Ekim–Ocak) ya da bugün kayıt varsa görünür.
     */
    @SuppressWarnings("unused") // ana ekrandan kaldırıldı; geri istenirse çağrısı eklenir
    private View buildHomeTodayElek(HomeGardenSnapshot garden) {
        Calendar cal = Calendar.getInstance();
        String todayIso = new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new java.util.Date());
        String todayTr = new java.text.SimpleDateFormat("dd.MM.yyyy", Locale.US).format(new java.util.Date());
        List<ElekRow> rows = new ArrayList<>();
        Cursor rc = null;
        try {
            rc = new ElekRepository(db).getArchiveRecords(db.getActiveSeasonYear(), -1, db.getActiveOwnerUid());
            while (rc != null && rc.moveToNext() && rows.size() < 40) {
                ElekRow r = new ElekRow();
                r.id = getLong(rc, "record_id");
                r.date = getString(rc, "record_date", "");
                r.garden = getString(rc, "garden_name", "-");
                r.kg = getDouble(rc, "total_kg");
                r.revenue = getDouble(rc, "total_revenue");
                rows.add(r);
            }
        } catch (Exception ignored) {
        } finally {
            if (rc != null) rc.close();
        }
        double todayKg = 0, todayTl = 0;
        int todayCount = 0;
        for (ElekRow r : rows) {
            String d = r.date.trim();
            if (d.startsWith(todayIso) || d.equals(todayTr)) { todayKg += r.kg; todayTl += r.revenue; todayCount++; }
        }
        if (!AlertRules.harvestMonth(cal.get(Calendar.MONTH) + 1) && todayCount == 0) return null;
        final int gold = GreenTheme.color(R.color.zd_warning);
        final long gardenId = garden != null && garden.id > 0 ? garden.id : 0;

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(16), dp(14), dp(16), dp(16));
        card.setBackground(round(CARD, 22, todayCount > 0 ? GREEN : gold));
        LinearLayout head = row();
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView k = text("BUGÜNÜN ELEĞİ", 12, MUTED, true);
        k.setLetterSpacing(0.08f);
        head.addView(k, new LinearLayout.LayoutParams(0, -2, 1));
        head.addView(text(todayCount > 0 ? "Yazıldı ✓" : "Henüz yazılmadı", 13, todayCount > 0 ? GREEN : gold, true));
        card.addView(head);
        if (todayCount > 0) {
            card.addView(text(TezgahModel.kg(todayKg) + "  ·  " + TezgahModel.tl(todayTl), 22, TEXT, true), blockTop(8));
            if (todayKg > 0 && todayTl > 0) {
                card.addView(text("ort. " + TezgahModel.money(todayTl / todayKg) + "/kg" + (todayCount > 1 ? " · " + todayCount + " kayıt" : ""),
                        13, MUTED, false), blockTop(2));
            }
        } else {
            TextView info = text("Toplama bitince kiloları yaz; tutar, ortalama ve sezon toplamı kendiliğinden çıksın.", 14, MUTED, false);
            info.setLineSpacing(0, 1.1f);
            card.addView(info, blockTop(8));
        }
        TextView write = text(todayCount > 0 ? "+  Bir elek daha yaz" : "Eleği yaz", 18, BG, true);
        write.setGravity(Gravity.CENTER);
        write.setBackground(round(GREEN, 16, Color.TRANSPARENT));
        write.setContentDescription("Elek kaydı yaz");
        write.setOnClickListener(v -> startActivity(new Intent(this, ElekActivity.class).putExtra("garden_id", gardenId)));
        LinearLayout.LayoutParams wp = new LinearLayout.LayoutParams(-1, dp(54));
        wp.topMargin = dp(12);
        card.addView(write, wp);
        TextView scan = text("📷  Defterden oku · fotoğraftan doldur", 15, GREEN, true);
        scan.setGravity(Gravity.CENTER);
        scan.setBackground(round(Color.TRANSPARENT, 14, GREEN));
        scan.setContentDescription("Defter sayfasının fotoğrafından elek kaydı doldur");
        scan.setOnClickListener(v -> startActivity(new Intent(this, ElekActivity.class).putExtra("garden_id", gardenId)
                .putExtra("open_notebook", true)));
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(-1, dp(46));
        sp.topMargin = dp(8);
        card.addView(scan, sp);

        // Son kayıtlar (bugün hariç en çok 3)
        int shown = 0;
        for (final ElekRow r : rows) {
            String d = r.date.trim();
            if (d.startsWith(todayIso) || d.equals(todayTr)) continue;
            if (shown == 0) {
                LinearLayout lh = row();
                lh.setGravity(Gravity.CENTER_VERTICAL);
                lh.setPadding(0, dp(14), 0, dp(2));
                TextView l = text("SON KAYITLAR", 12, MUTED, true);
                l.setLetterSpacing(0.08f);
                lh.addView(l, new LinearLayout.LayoutParams(0, -2, 1));
                TextView all = text("Tümü ›", 13, GREEN, true);
                all.setPadding(dp(10), dp(6), 0, dp(6));
                all.setOnClickListener(v -> startActivity(new Intent(this, ElekArchiveActivity.class)
                        .putExtra(ElekArchiveActivity.EXTRA_GARDEN_ID, -1L)));
                lh.addView(all);
                card.addView(lh);
            }
            if (shown++ >= 3) break;
            LinearLayout line = row();
            line.setGravity(Gravity.CENTER_VERTICAL);
            line.setMinimumHeight(dp(40));
            line.addView(text(shortElekDate(d) + "  ·  " + TezgahModel.kg(r.kg), 15, TEXT, true), new LinearLayout.LayoutParams(0, -2, 1));
            line.addView(text(TezgahModel.tl(r.revenue), 15, TEXT, true));
            line.setContentDescription(shortElekDate(d) + ", " + TezgahModel.kg(r.kg) + ", " + TezgahModel.tl(r.revenue) + ". Geçmişi aç.");
            line.setOnClickListener(v -> startActivity(new Intent(this, ElekArchiveActivity.class)
                    .putExtra(ElekArchiveActivity.EXTRA_GARDEN_ID, -1L)));
            card.addView(line);
        }
        return card;
    }

    private LinearLayout.LayoutParams blockTop(int top) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(top);
        return lp;
    }

    /** "2026-10-27" ya da "27.10.2026" → "27 Eki". */
    private static String shortElekDate(String d) {
        try {
            java.util.Date x = d.matches("\\d{4}-\\d{2}-\\d{2}.*")
                    ? new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(d.substring(0, 10))
                    : new java.text.SimpleDateFormat("dd.MM.yyyy", Locale.US).parse(d);
            return x == null ? d : new java.text.SimpleDateFormat("d MMM", new Locale("tr", "TR")).format(x);
        } catch (java.text.ParseException | RuntimeException e) {
            return d;
        }
    }

    private View buildHomeHero(
            final HomeGardenSnapshot garden,
            final TodayState today
    ) {
        final String key=homeWeatherKey(garden);
        if(homeWeather!=null && key.equals(homeWeather.key) && homeWeather.hero!=null
                && (homeWeather.forecastPending || homeWeather.currentPending
                || weatherCoordinates(garden.id).equals(homeWeather.coordinates))) {
            homeWeather.today=today;
            today.forecast=homeWeather.forecast;today.current=homeWeather.current;
            View cached=homeWeather.hero;
            if(cached.getParent() instanceof android.view.ViewGroup)
                ((android.view.ViewGroup)cached.getParent()).removeView(cached);
            if(homeWeather.refresh!=null)homeWeather.refresh.run();
            return cached;
        }
        final HomeWeatherState state=new HomeWeatherState();state.key=key;state.today=today;
        homeWeather=state;state.coordinates=weatherCoordinates(garden.id);

        final int gold=GreenTheme.color(R.color.zd_warning);

        LinearLayout hero=new LinearLayout(this);
        hero.setOrientation(LinearLayout.VERTICAL);
        hero.setPadding(dp(16),dp(18),dp(16),0);

        // 1) Selamlama + hatırlatmalar + profil
        LinearLayout top=row();
        top.setGravity(Gravity.TOP);
        LinearLayout greetingBox=new LinearLayout(this);
        greetingBox.setOrientation(LinearLayout.VERTICAL);
        greetingBox.addView(text(HomeDashboardModel.dateLine(Calendar.getInstance()),13,MUTED,false));
        final String userName=currentUserName();
        TextView greeting=text(dayGreeting()+", "+HomeDashboardModel.displayFirstName(userName),24,TEXT,true);
        greeting.setPadding(0,dp(3),0,0);
        greeting.setMaxLines(2);
        greeting.setEllipsize(TextUtils.TruncateAt.END);
        greetingBox.addView(greeting);
        top.addView(greetingBox,new LinearLayout.LayoutParams(0,-2,1));

        // Sohbet artık sağ üstte (alt menüden çıktı). Tur bu ikonu NAV+MEYDAN etiketinden bulur.
        ImageView chat=new ImageView(this);
        chat.setImageResource(R.drawable.ic_chat_nav);
        chat.setColorFilter(TEXT);
        chat.setPadding(dp(11),dp(11),dp(11),dp(11));
        chat.setBackground(round(CARD,22,BORDER));
        chat.setContentDescription("Sohbet");
        chat.setClickable(true);
        chat.setFocusable(true);
        chat.setTag(TanecikTour.NAV + "MEYDAN");
        chat.setOnClickListener(v -> showSection("MEYDAN"));
        LinearLayout.LayoutParams chatParams=new LinearLayout.LayoutParams(dp(44),dp(44));
        chatParams.setMargins(dp(8),0,0,0);
        top.addView(chat,chatParams);

        ImageView bell=new ImageView(this);
        bell.setImageResource(R.drawable.ic_bell_line);
        bell.setColorFilter(TEXT);
        bell.setPadding(dp(11),dp(11),dp(11),dp(11));
        bell.setBackground(round(CARD,22,BORDER));
        bell.setContentDescription("Bildirimleri aç");
        bell.setClickable(true);
        bell.setFocusable(true);
        bell.setOnClickListener(v -> startActivity(new Intent(ProducerFeedActivity.this,NotificationsActivity.class)));
        // Zil + okunmamış bildirim sayısı (kırmızı rozet).
        android.widget.FrameLayout bellFrame=new android.widget.FrameLayout(this);
        bellFrame.addView(bell,new android.widget.FrameLayout.LayoutParams(dp(44),dp(44)));
        bellBadge=text("",11,Color.WHITE,true);
        bellBadge.setGravity(Gravity.CENTER);
        bellBadge.setPadding(dp(4),0,dp(4),0);
        bellBadge.setMinWidth(dp(18));
        bellBadge.setBackground(round(GreenTheme.color(R.color.zd_danger),9,Color.TRANSPARENT));
        android.widget.FrameLayout.LayoutParams badgeParams=new android.widget.FrameLayout.LayoutParams(-2,dp(18));
        badgeParams.gravity=Gravity.TOP|Gravity.END;
        bellFrame.addView(bellBadge,badgeParams);
        refreshBellBadge();
        LinearLayout.LayoutParams bellParams=new LinearLayout.LayoutParams(dp(46),dp(46));
        bellParams.setMargins(dp(8),0,0,0);
        top.addView(bellFrame,bellParams);

        TextView avatar=circle(HomeDashboardModel.initials(userName),14,GreenTheme.color(R.color.zd_green_chip),TEXT);
        avatar.setContentDescription("Profil ve ayarlar");
        avatar.setClickable(true);
        avatar.setFocusable(true);
        avatar.setTag(TanecikTour.NAV + "PROFILE");
        avatar.setOnClickListener(v -> showSection("PROFILE"));
        LinearLayout.LayoutParams avatarParams=new LinearLayout.LayoutParams(dp(44),dp(44));
        avatarParams.setMargins(dp(8),0,0,0);
        top.addView(avatar,avatarParams);
        hero.addView(top);

        // Selamlamanın altında tek satır namaz bilgisi (bahçenin konumundan; Ayarlar'dan kapatılabilir)
        final PrayerLineView prayer=new PrayerLineView(this);
        final String prayerPlace=(!TextUtils.isEmpty(garden.neighborhood) ? garden.neighborhood.trim() : safe(garden.district,""))
                .replaceAll("(?iu)\\s+(mahallesi|mah\\.?|köyü)$","");
        if(garden.id>0 && PrayerLineView.enabled(this)){
            String[] geo=weatherCoordinates(garden.id).split("\\|",-1);
            try{
                if(geo.length==2 && !geo[0].isEmpty() && !geo[1].isEmpty())
                    prayer.setLocation(Double.parseDouble(geo[0]),Double.parseDouble(geo[1]),prayerPlace);
            }catch(NumberFormatException ignored){ }
            prayer.setPadding(0,dp(6),0,dp(2));
            hero.addView(prayer,new LinearLayout.LayoutParams(-1,-2));
        }

        // 2) Bahçe seçici: tam genişlik; solda bahçe adı (ve köyü), sağda sezon. Satırın sağı boş kalmasın.
        LinearLayout place=row();
        place.setGravity(Gravity.CENTER_VERTICAL);
        place.setMinimumHeight(dp(48));
        place.setPadding(dp(16),dp(6),dp(14),dp(6));
        place.setBackground(round(CARD,24,BORDER));
        place.setClickable(true);
        place.setFocusable(true);
        LinearLayout placeTexts=new LinearLayout(this);
        placeTexts.setOrientation(LinearLayout.VERTICAL);
        TextView placeName=text(garden.id>0 ? garden.name : "Bahçe seç",15,TEXT,true);
        placeName.setSingleLine(true);
        placeName.setEllipsize(TextUtils.TruncateAt.END);
        placeTexts.addView(placeName);
        String where=garden.id>0 ? (safe(garden.neighborhood,"").isEmpty() ? safe(garden.district,"")
                : garden.neighborhood.trim()+(safe(garden.district,"").isEmpty() ? "" : ", "+garden.district.trim())) : "";
        if(!where.isEmpty()){
            TextView placeWhere=text(where,11,MUTED,false);
            placeWhere.setSingleLine(true);
            placeWhere.setEllipsize(TextUtils.TruncateAt.END);
            placeTexts.addView(placeWhere);
        }
        place.addView(placeTexts,new LinearLayout.LayoutParams(0,-2,1));
        TextView placeSeason=text(garden.id>0 ? db.getActiveSeasonYear()+" sezonu  ▾" : "▾",13,GREEN,true);
        placeSeason.setPadding(dp(10),0,0,0);
        place.addView(placeSeason,new LinearLayout.LayoutParams(-2,-2));
        place.setContentDescription(garden.id>0
                ? "Aktif bahçe: "+garden.name+". Değiştirmek için dokun."
                : "Aktif bahçe seç");
        place.setOnClickListener(v -> showHomeGardenPicker(garden.id));
        LinearLayout.LayoutParams placeParams=new LinearLayout.LayoutParams(-1,-2);
        placeParams.setMargins(0,dp(14),0,0);
        hero.addView(place,placeParams);


        // 2b) Yağhane mevsiminde sıra yoksa: belirgin "Sıra ekle" şeridi (takvimden önce, kaydırmadan görünür).
        // Ana sayfa hero'su önbellekten yeniden kullanılabildiği için şerit her zaman eklenir (etiketli);
        // görünürlüğü buildHomeSection'da o anki sıra durumuna göre ayarlanır.
        if (yaghaneMevsimiSimdi()) {
            try {
                View serit = siramSeritKart();
                serit.setTag(SERIT_ETIKETI);
                serit.setVisibility(seritGorunsun() ? View.VISIBLE : View.GONE);
                hero.addView(serit, homeCardParams(14));
            } catch (RuntimeException ignored) {
            }
        }

        // 3) Zeytin takvimi
        View seasonCard=buildHomeSeasonCard(today,gold);
        seasonCard.setTag(TanecikTour.TAG_TAKVIM);   // Tanecik turu bu karta zıplar
        hero.addView(seasonCard,homeCardParams(14));

        // 4) Hava kartı
        LinearLayout weatherCard=new LinearLayout(this);
        weatherCard.setOrientation(LinearLayout.VERTICAL);
        weatherCard.setPadding(dp(16),dp(14),dp(16),dp(16));
        weatherCard.setBackground(round(CARD,20,BORDER));

        LinearLayout weatherTop=row();
        LinearLayout nowBox=new LinearLayout(this);
        nowBox.setOrientation(LinearLayout.VERTICAL);
        final TextView temp=text("☀ —°",30,TEXT,true);
        temp.setIncludeFontPadding(false);
        nowBox.addView(temp);
        final TextView weatherStatus=text(
                garden.id>0 ? "Bahçe havası yükleniyor" : "Önce bahçe kaydet",
                13,MUTED,false);
        weatherStatus.setSingleLine(true);
        weatherStatus.setEllipsize(TextUtils.TruncateAt.END);
        weatherStatus.setPadding(0,dp(4),0,0);
        nowBox.addView(weatherStatus);
        weatherTop.addView(nowBox,new LinearLayout.LayoutParams(0,-2,1));

        final TextView toggle=text("Saatlik  ›",13,GREEN,true);
        toggle.setGravity(Gravity.CENTER_VERTICAL|Gravity.RIGHT);
        toggle.setMinHeight(dp(44));
        toggle.setPadding(dp(10),0,0,0);
        toggle.setContentDescription("Saatlik ve 5 günlük tahmini göster");
        toggle.setVisibility(garden.id>0 ? View.VISIBLE : View.GONE);
        weatherTop.addView(toggle,new LinearLayout.LayoutParams(-2,-2));
        weatherCard.addView(weatherTop);

        final LinearLayout conditions=new LinearLayout(this);
        conditions.setOrientation(LinearLayout.VERTICAL);
        final boolean weatherLoading=garden.id>0 && weatherRepository!=null;
        if(weatherLoading){
            // Yer tutucu satırlar gerçek satırlarla aynı yükseklikte: tahmin gelince kart
            // büyümez, altındaki içerik aşağı kaymaz ("atlama" olmaz).
            renderHomeConditionPlaceholders(conditions);
        } else {
            TextView loading=text("Hava tahmini için önce bir bahçe seç",13,MUTED,false);
            loading.setPadding(0,dp(6),0,dp(4));
            conditions.addView(loading);
        }
        LinearLayout.LayoutParams conditionParams=new LinearLayout.LayoutParams(-1,-2);
        conditionParams.setMargins(0,dp(12),0,0);
        weatherCard.addView(conditions,conditionParams);

        final LinearLayout rainBars=row();
        rainBars.setGravity(Gravity.BOTTOM);
        if(weatherLoading) renderHomeRainBars(rainBars,null,true); else rainBars.setVisibility(View.GONE);
        LinearLayout.LayoutParams rainParams=new LinearLayout.LayoutParams(-1,-2);
        rainParams.setMargins(0,dp(14),0,0);
        weatherCard.addView(rainBars,rainParams);

        final LinearLayout forecastPanel=new LinearLayout(this);
        forecastPanel.setOrientation(LinearLayout.VERTICAL);
        forecastPanel.setVisibility(View.GONE);
        LinearLayout.LayoutParams panelParams=new LinearLayout.LayoutParams(-1,-2);
        panelParams.setMargins(0,dp(14),0,0);
        weatherCard.addView(forecastPanel,panelParams);

        final Runnable showPanel=() -> {
            forecastPanel.setVisibility(View.VISIBLE);
            toggle.setText("Gizle  ˄");
            toggle.setContentDescription("Saatlik ve 5 günlük tahmini gizle");
        };
        toggle.setOnClickListener(v -> {
            if(forecastPanel.getVisibility()==View.VISIBLE){
                forecastPanel.setVisibility(View.GONE);
                toggle.setText("Saatlik  ›");
                toggle.setContentDescription("Saatlik ve 5 günlük tahmini göster");
            } else showPanel.run();
        });
        state.expandForecast=showPanel;
        // Kartın arkasında havaya göre hafif animasyon (yağmur, kar, bulut, güneş…); yazılar üstte kalır.
        final WeatherSkyView sky=new WeatherSkyView(this);
        android.widget.FrameLayout weatherHolder=new android.widget.FrameLayout(this);
        weatherHolder.setBackground(weatherCard.getBackground());
        weatherCard.setBackground(null);
        weatherHolder.setClipToOutline(true);
        weatherHolder.addView(sky,new android.widget.FrameLayout.LayoutParams(-1,-1));
        weatherHolder.addView(weatherCard,new android.widget.FrameLayout.LayoutParams(-1,-2));
        // Önizleme: dereceye uzun basınca animasyonlar sırayla görünür (bir sonraki güncellemede gerçek havaya döner).
        final int[] previewCodes={63,95,73,53,45,0,2,3};
        final int[] previewAt={0};
        temp.setOnLongClickListener(v -> {
            int code=previewCodes[previewAt[0]++%previewCodes.length];
            sky.setWeather(code,true,20);
            android.widget.Toast.makeText(this,"Önizleme: "+WeatherSky.describe(WeatherSky.kind(code)),android.widget.Toast.LENGTH_SHORT).show();
            return true;
        });
        state.weatherCard=weatherHolder;
        weatherHolder.setTag(TanecikTour.TAG_HAVA);
        hero.addView(weatherHolder,homeCardParams(12));

        state.refresh=() -> {
            if(!weatherStateCurrent(state) || garden.id<=0 || weatherRepository==null)return;
            long now=android.os.SystemClock.elapsedRealtime();
            if(!state.forecastPending && (state.forecastAttempt==0 || now-state.forecastAttempt>=WEATHER_REFRESH_MS)) {
                state.forecastPending=true;state.forecastAttempt=now;
                weatherRepository.loadForecastForGarden(garden.id,garden.province,garden.district,garden.neighborhood,
                        new WeatherRepository.ForecastCallback() {
                            @Override public void onSuccess(WeatherRepository.WeatherForecast forecast) {
                                runOnUiThread(() -> {
                                    state.forecastPending=false;
                                    if(!weatherStateCurrent(state))return;
                                    state.forecast=forecast;state.today.forecast=forecast;
                                    state.coordinates=weatherCoordinates(garden.id);
                                    String fingerprint=weatherFingerprint(forecast);
                                    boolean changed=!fingerprint.equals(state.fingerprint);
                                    if(changed) {
                                        state.fingerprint=fingerprint;
                                        boolean daily=forecastPanel.getTag() instanceof Boolean && (Boolean)forecastPanel.getTag();
                                        renderWeatherForecastPanel(forecastPanel,forecast,daily);
                                        renderHomeRainBars(rainBars,forecast);
                                    }
                                    renderHomeConditions(conditions,state);
                                    if(changed && isTodayCurrent(state.today))renderTodayRecommendations(state.today);
                                });
                            }
                            @Override public void onError(String message) {
                                runOnUiThread(() -> {
                                    state.forecastPending=false;
                                    if(!weatherStateCurrent(state) || state.forecast!=null)return;
                                    conditions.removeAllViews();
                                    rainBars.removeAllViews();rainBars.setVisibility(View.GONE);
                                    TextView error=text("☁ "+message,13,MUTED,false);
                                    error.setPadding(0,dp(6),0,dp(4));
                                    conditions.addView(error);
                                });
                            }
                        });
            }
            if(!state.currentPending && (state.currentAttempt==0 || now-state.currentAttempt>=WEATHER_REFRESH_MS)) {
                state.currentPending=true;state.currentAttempt=now;
                weatherRepository.loadForGarden(garden.id,garden.province,garden.district,garden.neighborhood,
                        new WeatherRepository.Callback() {
                            @Override public void onSuccess(WeatherRepository.WeatherSnapshot w) {
                                runOnUiThread(() -> {
                                    state.currentPending=false;
                                    if(!weatherStateCurrent(state))return;
                                    state.current=w;state.today.current=w;
                                    state.coordinates=weatherCoordinates(garden.id);
                                    temp.setText(w.icon+" "+Math.round(w.temperatureC)+"°");
                                    sky.setWeather(w.weatherCode,w.isDay,w.windKmh);
                                    if(PrayerLineView.enabled(ProducerFeedActivity.this) && prayer.getVisibility()!=View.VISIBLE
                                            && w.latitude!=0 && w.longitude!=0)
                                        prayer.setLocation(w.latitude,w.longitude,prayerPlace);
                                    String detail=w.condition;
                                    if(!Double.isNaN(w.windKmh)&&w.windKmh>=1)detail+=" · rüzgâr "+Math.round(w.windKmh)+" km/s";
                                    weatherStatus.setText(detail);
                                    if(state.forecast!=null)renderHomeConditions(conditions,state);
                                    if(isTodayCurrent(state.today))renderTodayRecommendations(state.today);
                                });
                            }
                            @Override public void onError(String message) {
                                runOnUiThread(() -> {
                                    state.currentPending=false;
                                    if(!weatherStateCurrent(state) || state.current!=null)return;
                                    temp.setText("☁ —°");weatherStatus.setText(message);
                                });
                            }
                        });
            }
        };
        state.refresh.run();
        hero.setLayoutParams(new LinearLayout.LayoutParams(-1,-2));
        state.hero=hero;
        return hero;
    }

    // ------------------------------------------------------------------
    // Ana Sayfa · Zeytin Ligi kartı (HomeLeagueModel kuralları)
    // ------------------------------------------------------------------
    private static final long HOME_LEAGUE_CACHE_MS = 10 * 60 * 1000L;
    private HomeLeagueModel.Input homeLeagueCache;
    private String homeLeagueCacheKey = "";
    private long homeLeagueCacheAt;
    private int homeLeagueSerial;

    private String homeLeagueHiddenKey(String uid) { return "home_league_card_hidden_" + uid; }

    /** Kart yüklenene kadar görünmez; bölge bilinmiyorsa ya da gizlendiyse hiç görünmez. */
    private FrameLayout homeLeagueHost;
    private String homeLeagueHostUid = "";
    private boolean homeLeagueLoading;
    /** Davet paylaşım penceresi açıldı; dönüşteki onResume Ana Sayfa'yı yeniden kurmasın. */
    private boolean skipNextHomeRefresh;
    private String homeLeagueLoadingKey = "";
    private String homeLeagueShownSignature = "";

    private String homeLeagueLastKey(String key) { return "home_league_last_" + key; }

    /**
     * Atlamasız kart: yükseklik, sayfa çizilmeden ÖNCE belli olur. Önce bellekteki/kayıtlı son
     * durum, o da yoksa yerel arşiv (eşzamanlı, küçük bir SQLite okuması) gösterilir. Ağ sonucu
     * gelince kart yalnızca içeriği gerçekten değiştiyse yerinde güncellenir. Ana Sayfa birkaç kez
     * yeniden kurulsa da (onResume, gönderi/özel veri senkronu) tek bir ağ isteği yürür.
     */
    private View buildHomeLeagueCard() {
        final FrameLayout host = new FrameLayout(this);
        host.setVisibility(View.GONE);
        homeLeagueHost = null;
        final int year = db.getActiveSeasonYear();
        final String uid = db.getActiveOwnerUid() == null ? "" : db.getActiveOwnerUid();
        if (uid.isEmpty() || "1".equals(db.getSetting(homeLeagueHiddenKey(uid), "0"))) return host;
        final String key = uid + "_" + year;
        homeLeagueHost = host; homeLeagueHostUid = uid;

        HomeLeagueModel.Input initial = null;
        if (homeLeagueCache != null && key.equals(homeLeagueCacheKey)) initial = homeLeagueCache;
        if (initial == null) initial = HomeLeagueModel.decode(db.getSetting(homeLeagueLastKey(key), ""));
        ZeytinLeagueRepository.Result local = null;
        if (initial == null) {
            try {
                local = new ZeytinLeagueRepository().local(db, year, uid);
                initial = homeLeagueInput(null, local);
            } catch (RuntimeException e) {
                return host; // Yerel arşiv okunamadı: kart gösterilmez.
            }
        }
        homeLeagueShownSignature = "";
        renderHomeLeagueCard(host, initial, uid);

        boolean fresh = homeLeagueCache != null && key.equals(homeLeagueCacheKey)
                && System.currentTimeMillis() - homeLeagueCacheAt < HOME_LEAGUE_CACHE_MS;
        if (fresh || (homeLeagueLoading && key.equals(homeLeagueLoadingKey))) return host;
        startHomeLeagueLoad(year, uid, key, local);
        return host;
    }

    private void startHomeLeagueLoad(int year, String uid, String key, ZeytinLeagueRepository.Result knownLocal) {
        final int serial = ++homeLeagueSerial;
        homeLeagueLoading = true; homeLeagueLoadingKey = key;
        final android.content.Context app = getApplicationContext();
        new Thread(() -> {
            ZeytinLeagueRepository.Result local = knownLocal;
            if (local == null) {
                DatabaseHelper helper = new DatabaseHelper(app);
                try {
                    local = new ZeytinLeagueRepository().local(helper, year, uid);
                } catch (RuntimeException e) {
                    runOnUiThread(() -> { if (serial == homeLeagueSerial) homeLeagueLoading = false; });
                    return;
                } finally {
                    helper.close();
                }
            }
            final ZeytinLeagueRepository.Result finalLocal = local;
            runOnUiThread(() -> {
                if (serial != homeLeagueSerial || isFinishing()) return;
                new ZeytinLeagueRepository().published(year, uid, finalLocal, result -> {
                    if (serial != homeLeagueSerial || isFinishing()) return;
                    final HomeLeagueModel.Input in = homeLeagueInput(result, finalLocal);
                    if (in.published && in.myRank > 0 || in.raceStarted) { finishHomeLeague(in, key, uid, serial); return; }
                    MarketCloudRepository cloud = new MarketCloudRepository(db, uid);
                    if (!cloud.canUseCloud()) { finishHomeLeague(in, key, uid, serial); return; }
                    final String ownRegion = finalLocal.local == null ? "" : finalLocal.local.region;
                    cloud.loadLeagueRegions(year, (regions, error) -> {
                        if (error == null && regions != null) {
                            for (MarketCloudRepository.LeagueRegionStat r : regions) {
                                if (r != null && r.id.equals(ownRegion)) in.regionProducers = r.producerCount;
                            }
                        }
                        finishHomeLeague(in, key, uid, serial);
                    });
                });
            });
        }, "home-league").start();
    }

    private void finishHomeLeague(HomeLeagueModel.Input in, String key, String uid, int serial) {
        if (serial != homeLeagueSerial || isFinishing()) return;
        homeLeagueLoading = false;
        homeLeagueCache = in; homeLeagueCacheKey = key; homeLeagueCacheAt = System.currentTimeMillis();
        db.setSetting(homeLeagueLastKey(key), HomeLeagueModel.encode(in));
        // Ana Sayfa bu sırada yeniden kurulduysa en güncel karta yaz; içerik aynıysa dokunma.
        FrameLayout host = homeLeagueHost;
        if (host != null && uid.equals(homeLeagueHostUid)) renderHomeLeagueCard(host, in, uid);
    }

    /** Yayın sonucu + yerel önizlemeden yalnızca kullanıcının kendi durumunu çıkarır. */
    private HomeLeagueModel.Input homeLeagueInput(ZeytinLeagueRepository.Result result, ZeytinLeagueRepository.Result local) {
        HomeLeagueModel.Input in = new HomeLeagueModel.Input();
        ZeytinLeagueScore.Producer me = local.local;
        in.localKg = me == null ? 0 : me.kg;
        String regionId = me == null ? "" : me.region;
        boolean fresh = result != null && result.published
                && ZeytinLeagueRepository.fresh(result.publishedAtMs, System.currentTimeMillis());
        in.published = fresh;
        if (fresh && result.mine != null) { regionId = result.mine.region; in.myRank = result.mine.rank; in.myScore = result.mine.score; }
        ZeytinLeagueRepository.Result source = fresh ? result : local;
        for (ZeytinLeagueRepository.Region r : source.regions) {
            if (r == null || r.id == null || !r.id.equals(regionId)) continue;
            if (r.name != null) in.regionName = r.name;
            if (fresh && !r.top.isEmpty()) {
                in.raceStarted = true;
                in.topScores = new double[r.top.size()];
                for (int i = 0; i < r.top.size(); i++) in.topScores[i] = r.top.get(i).score;
            }
        }
        if (in.regionName.isEmpty()) {
            for (ZeytinLeagueRepository.Region r : local.regions) if (r != null && r.name != null) in.regionName = r.name;
        }
        return in;
    }

    private void renderHomeLeagueCard(FrameLayout host, HomeLeagueModel.Input in, String uid) {
        final HomeLeagueModel.Card c = HomeLeagueModel.build(in);
        String signature = HomeLeagueModel.signature(c);
        if (host.getChildCount() > 0 && signature.equals(homeLeagueShownSignature)) return; // değişiklik yok
        homeLeagueShownSignature = signature;
        host.removeAllViews();
        if (c == null) { host.setVisibility(View.GONE); return; }
        int gold = GreenTheme.color(R.color.zd_warning);
        int bronze = 0xffc89470;
        int cupColor = c.state == HomeLeagueModel.State.LEADER ? gold
                : c.state == HomeLeagueModel.State.RANKED ? (in.myRank <= 3 ? bronze : GREEN) : 0xff5e767c;
        boolean strong = c.state == HomeLeagueModel.State.LEADER || c.state == HomeLeagueModel.State.RANKED;

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(14), dp(12), dp(12), dp(12));
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(20));
        bg.setColor(strong ? GREEN_SOFT : CARD);
        bg.setStroke(dp(1), c.state == HomeLeagueModel.State.LEADER ? gold : strong ? GREEN : BORDER);
        card.setBackground(bg);
        card.setMinimumHeight(dp(64));

        LinearLayout line = row();
        FrameLayout cup = new FrameLayout(this);
        GradientDrawable ring = new GradientDrawable();
        ring.setShape(GradientDrawable.OVAL);
        ring.setColor(GreenTheme.color(R.color.zd_bg));
        if (strong) ring.setStroke(dp(1), cupColor); else ring.setStroke(dp(1), cupColor, dp(3), dp(3));
        cup.setBackground(ring);
        ImageView cupIcon = new ImageView(this);
        cupIcon.setImageResource(R.drawable.ic_league_nav);
        cupIcon.setColorFilter(cupColor);
        cupIcon.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        cup.addView(cupIcon, new FrameLayout.LayoutParams(dp(24), dp(24), Gravity.CENTER));
        line.addView(cup, new LinearLayout.LayoutParams(dp(44), dp(44)));

        LinearLayout copy = new LinearLayout(this);
        copy.setOrientation(LinearLayout.VERTICAL);
        copy.setPadding(dp(12), 0, dp(8), 0);
        copy.addView(text(c.overline, 11, c.state == HomeLeagueModel.State.LEADER ? gold : strong ? GREEN : MUTED, true));
        TextView title = text(c.title, 15, TEXT, true);
        title.setPadding(0, dp(2), 0, 0);
        copy.addView(title);
        TextView sub = text(c.sub, 12, GreenTheme.color(R.color.zd_text_soft), false);
        sub.setPadding(0, dp(2), 0, 0);
        copy.addView(sub);
        line.addView(copy, new LinearLayout.LayoutParams(0, -2, 1));

        if (c.invite) {
            TextView invite = text("Davet et", 13, GreenTheme.color(R.color.zd_bg), true);
            invite.setGravity(Gravity.CENTER);
            invite.setPadding(dp(14), 0, dp(14), 0);
            GradientDrawable pill = new GradientDrawable();
            pill.setCornerRadius(dp(20)); pill.setColor(GREEN);
            invite.setBackground(pill);
            invite.setContentDescription("Bölgendeki üreticileri davet et");
            invite.setOnClickListener(v -> {
                Intent share = new Intent(Intent.ACTION_SEND);
                share.setType("text/plain");
                share.putExtra(Intent.EXTRA_TEXT, HomeLeagueModel.inviteText(in.regionName));
                skipNextHomeRefresh = true;
                startActivity(Intent.createChooser(share, "Davet et"));
            });
            line.addView(invite, new LinearLayout.LayoutParams(-2, dp(40)));
        } else {
            TextView chevron = text("›", 22, MUTED, false);
            chevron.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            line.addView(chevron);
        }
        card.addView(line);

        if (c.progressText != null && !c.progressText.isEmpty()) {
            if (c.progressPercent >= 0) {
                FrameLayout track = new FrameLayout(this);
                GradientDrawable trackBg = new GradientDrawable();
                trackBg.setCornerRadius(dp(3)); trackBg.setColor(GreenTheme.color(R.color.zd_bg));
                track.setBackground(trackBg);
                View fill = new View(this);
                GradientDrawable fillBg = new GradientDrawable();
                fillBg.setCornerRadius(dp(3)); fillBg.setColor(MUTED);
                fill.setBackground(fillBg);
                track.addView(fill, new FrameLayout.LayoutParams(0, -1));
                final int percent = c.progressPercent;
                track.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
                    int w = Math.round((r - l) * percent / 100f);
                    if (fill.getLayoutParams().width != w) { fill.getLayoutParams().width = w; fill.requestLayout(); }
                });
                LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(-1, dp(6));
                tp.topMargin = dp(10);
                card.addView(track, tp);
            }
            TextView progress = text(c.progressText, 11, MUTED, false);
            progress.setPadding(0, dp(4), 0, 0);
            card.addView(progress);
        }
        if (c.checklist) {
            LinearLayout chips = row();
            chips.setPadding(0, dp(10), 0, 0);
            chips.addView(homeLeagueChip(c.kgOk ? "✓ En az 100 kg" : "· En az 100 kg", c.kgOk));
            View gap = new View(this);
            chips.addView(gap, new LinearLayout.LayoutParams(dp(6), 1));
            chips.addView(homeLeagueChip("· Paylaşılan satış", false));
            card.addView(chips);
        }

        card.setContentDescription(c.accessibility + " Zeytin Ligi'ni açmak için dokun. Gizlemek için basılı tut.");
        card.setOnClickListener(v -> showSection("REPORTS"));
        card.setOnLongClickListener(v -> {
            new android.app.AlertDialog.Builder(this)
                    .setTitle("Zeytin Ligi kartı")
                    .setMessage("Bu kartı Ana Sayfa'dan gizlemek ister misin? Zeytin Ligi ekranından yeniden açabilirsin.")
                    .setPositiveButton("Gizle", (d, w) -> {
                        db.setSetting(homeLeagueHiddenKey(uid), "1");
                        host.removeAllViews();
                        host.setVisibility(View.GONE);
                    })
                    .setNegativeButton("Vazgeç", null)
                    .show();
            return true;
        });
        host.addView(card, new FrameLayout.LayoutParams(-1, -2));
        host.setVisibility(View.VISIBLE);
    }

    private TextView homeLeagueChip(String label, boolean ok) {
        TextView chip = text(label, 11, ok ? GREEN : GreenTheme.color(R.color.zd_text_soft), true);
        chip.setPadding(dp(10), dp(4), dp(10), dp(4));
        GradientDrawable d = new GradientDrawable();
        d.setCornerRadius(dp(12));
        if (ok) d.setStroke(dp(1), GREEN); else d.setStroke(dp(1), BORDER, dp(3), dp(3));
        chip.setBackground(d);
        return chip;
    }

    private LinearLayout.LayoutParams homeCardParams(int topMargin) {
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);
        p.setMargins(0,dp(topMargin),0,0);
        return p;
    }

    private View buildHomeSeasonCard(TodayState today,int gold) {
        LinearLayout card=new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(16),dp(14),dp(16),dp(14));
        card.setBackground(round(CARD,20,BORDER));
        int phase=HomeDashboardModel.seasonPhase(Calendar.getInstance().get(Calendar.MONTH));

        LinearLayout head=row();
        head.setGravity(Gravity.BOTTOM);
        LinearLayout titles=new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        TextView label=text("ZEYTİN TAKVİMİ",11,MUTED,true);
        label.setLetterSpacing(0.08f);
        titles.addView(label);
        TextView title=text(HomeDashboardModel.phaseTitle(phase),19,gold,true);
        title.setPadding(0,dp(2),0,0);
        titles.addView(title);
        head.addView(titles,new LinearLayout.LayoutParams(0,-2,1));
        long lastHarvest=-1;
        for(GardenTodayAdvisor.Record r:today.records){
            if(!"Hasat".equalsIgnoreCase(r.type))continue;
            long d=daysSince(r.date);
            if(d>=0 && (lastHarvest<0 || d<lastHarvest))lastHarvest=d;
        }
        tanecikLastHarvest=lastHarvest;
        tanecikHasGarden=today.scope.garden>0;
        TextView harvest=text(today.scope.garden>0 ? HomeDashboardModel.lastHarvestText(lastHarvest)+"  ›" : "",12,
                lastHarvest<0 ? GREEN : MUTED,lastHarvest<0);
        harvest.setGravity(Gravity.RIGHT);
        if(today.scope.garden>0){
            // Dokununca bu bahçe için hasat kaydı açılır.
            final long harvestGarden=today.scope.garden;
            harvest.setMinHeight(dp(36));
            harvest.setGravity(Gravity.RIGHT|Gravity.CENTER_VERTICAL);
            harvest.setClickable(true);
            harvest.setFocusable(true);
            harvest.setContentDescription(HomeDashboardModel.lastHarvestText(lastHarvest)+". Elek kaydı girmek için dokun.");
            // Tek kayıt: elek kaydı hasat ve satış olarak da sayılır; buradan elek formu açılır.
            harvest.setOnClickListener(v -> startActivity(new Intent(this, ElekActivity.class).putExtra("garden_id",harvestGarden)));
        }
        head.addView(harvest,new LinearLayout.LayoutParams(-2,-2));
        card.addView(head);

        // Dönemin içinde neredeyiz: "Hasadın 5. haftası · yaklaşık 9 hafta kaldı" + ince ilerleme çubuğu.
        HomeDashboardModel.PhaseProgress progress=HomeDashboardModel.phaseProgress(Calendar.getInstance());
        TextView progressText=text(HomeDashboardModel.phaseProgressText(phase,progress),12,TEXT,false);
        progressText.setPadding(0,dp(6),0,0);
        card.addView(progressText);
        LinearLayout bar=new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setBackground(round(BORDER,3,BORDER));
        final View barFill=new View(this);
        barFill.setBackground(round(gold,3,gold));
        bar.addView(barFill,new LinearLayout.LayoutParams(0,-1,progress.fraction));
        bar.addView(new View(this),new LinearLayout.LayoutParams(0,-1,1f-progress.fraction));
        LinearLayout.LayoutParams barLp=new LinearLayout.LayoutParams(-1,dp(4));
        barLp.setMargins(0,dp(6),0,0);
        card.addView(bar,barLp);

        LinearLayout track=row();
        track.setClipChildren(false);
        List<View> dots=new ArrayList<>(), segments=new ArrayList<>();
        View halo=null;
        track.setGravity(Gravity.TOP);
        int line=BORDER;
        StringBuilder description=new StringBuilder("Genel zeytin takvimi. Şu an: ")
                .append(HomeDashboardModel.phaseTitle(phase)).append('.');
        for(int i=0;i<HomeDashboardModel.PHASE_NAMES.length;i++){
            LinearLayout column=new LinearLayout(this);
            column.setOrientation(LinearLayout.VERTICAL);
            LinearLayout marker=row();
            View dot=new View(this);
            dots.add(dot);
            GradientDrawable dotShape=new GradientDrawable();
            dotShape.setShape(GradientDrawable.OVAL);
            dotShape.setColor(i==phase ? gold : i<phase ? GREEN : line);
            int size=dp(i==phase ? 12 : 8);
            if(i==phase)dotShape.setStroke(dp(3),(gold & 0x00FFFFFF)|0x40000000);
            dot.setBackground(dotShape);
            if(i==phase){
                // "Buradasın": altın noktanın arkasında yavaşça büyüyüp sönen halka.
                android.widget.FrameLayout here=new android.widget.FrameLayout(this);
                here.setClipChildren(false);
                halo=new View(this);
                GradientDrawable haloShape=new GradientDrawable();
                haloShape.setShape(GradientDrawable.OVAL);
                haloShape.setColor(gold);
                halo.setBackground(haloShape);
                halo.setAlpha(0f);
                here.addView(halo,new android.widget.FrameLayout.LayoutParams(size,size,Gravity.CENTER));
                here.addView(dot,new android.widget.FrameLayout.LayoutParams(size,size,Gravity.CENTER));
                marker.addView(here,new LinearLayout.LayoutParams(size,size));
            } else marker.addView(dot,new LinearLayout.LayoutParams(size,size));
            View segment=new View(this);
            segments.add(segment);
            segment.setBackgroundColor(i<phase ? GREEN : i==HomeDashboardModel.PHASE_NAMES.length-1 ? Color.TRANSPARENT : line);
            LinearLayout.LayoutParams sp=new LinearLayout.LayoutParams(0,dp(2),1);
            sp.setMargins(dp(3),0,dp(3),0);
            marker.addView(segment,sp);
            marker.setMinimumHeight(dp(16));
            marker.setClipChildren(false);
            column.setClipChildren(false);
            column.addView(marker,new LinearLayout.LayoutParams(-1,dp(16)));
            TextView name=text(HomeDashboardModel.PHASE_NAMES[i]+"\n"+HomeDashboardModel.PHASE_MONTHS[i],10,
                    i==phase ? TEXT : MUTED,i==phase);
            name.setLineSpacing(0,1.05f);
            name.setPadding(0,dp(4),0,0);
            column.addView(name);
            track.addView(column,new LinearLayout.LayoutParams(0,-2,1));
        }
        track.setContentDescription(description.toString());
        track.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        LinearLayout.LayoutParams tp=new LinearLayout.LayoutParams(-1,-2);
        tp.setMargins(0,dp(14),0,0);
        card.addView(track,tp);

        animateSeasonTrack(dots,segments,halo,barFill,phase);

        TextView note=text("Genel takvim; bölgene ve yıla göre değişebilir.",11,MUTED,false);
        note.setPadding(0,dp(10),0,0);
        card.addView(note);
        return card;
    }

    /** Takvim şeridi bu açılışta bir kez dolsun (her ana ekran yenilemesinde tekrar oynamasın). */
    private static boolean seasonTrackPlayed;

    /**
     * Zeytin takvimi animasyonu: açılışta çizgi soldan sağa dolar, noktalar sırayla belirir, ilerleme çubuğu dolar;
     * ardından yalnız "buradasın" halkası yavaşça nefes alır (ekrandan çıkınca durur).
     */
    private void animateSeasonTrack(List<View> dots,List<View> segments,View halo,View barFill,int phase) {
        boolean play=!seasonTrackPlayed;
        seasonTrackPlayed=true;
        long step=140;
        if(play){
            android.view.animation.OvershootInterpolator pop=new android.view.animation.OvershootInterpolator(2f);
            for(int i=0;i<dots.size();i++){
                View dot=dots.get(i);
                dot.setScaleX(0f);dot.setScaleY(0f);
                dot.animate().scaleX(1f).scaleY(1f).setStartDelay(150+i*step).setDuration(240).setInterpolator(pop).start();
            }
            for(int i=0;i<segments.size();i++){
                View segment=segments.get(i);
                segment.setPivotX(0f);segment.setScaleX(0f);
                segment.animate().scaleX(1f).setStartDelay(150+i*step+90).setDuration(170).start();
            }
            barFill.setPivotX(0f);barFill.setScaleX(0f);
            barFill.animate().scaleX(1f).setStartDelay(150+(phase+1)*step).setDuration(600)
                    .setInterpolator(new android.view.animation.DecelerateInterpolator()).start();
        }
        if(halo==null)return;
        final android.animation.ObjectAnimator breathe=android.animation.ObjectAnimator.ofPropertyValuesHolder(halo,
                android.animation.PropertyValuesHolder.ofFloat(View.SCALE_X,1f,2.3f),
                android.animation.PropertyValuesHolder.ofFloat(View.SCALE_Y,1f,2.3f),
                android.animation.PropertyValuesHolder.ofFloat(View.ALPHA,0.55f,0f));
        breathe.setDuration(1900);
        breathe.setRepeatCount(android.animation.ValueAnimator.INFINITE);
        breathe.setStartDelay(play ? 150+(phase+1)*step+300 : 0);
        halo.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener(){
            @Override public void onViewAttachedToWindow(View v){ if(!breathe.isStarted())breathe.start(); }
            @Override public void onViewDetachedFromWindow(View v){ breathe.cancel(); }
        });
        if(halo.isAttachedToWindow())breathe.start();
    }

    private void renderHomeConditions(LinearLayout container,HomeWeatherState state) {
        if(state.forecast==null)return;
        Calendar now=Calendar.getInstance();
        List<HomeDashboardModel.Hour> hours=new ArrayList<>();
        for(WeatherRepository.HourlyForecast h:state.forecast.hourly)
            hours.add(new HomeDashboardModel.Hour(h.timeIso,h.precipitationProbability,h.windKmh,h.temperatureC));
        List<HomeDashboardModel.Day> days=new ArrayList<>();
        for(WeatherRepository.DailyForecast d:state.forecast.daily)
            days.add(new HomeDashboardModel.Day(d.dateIso,d.precipitationProbability,d.maxTemperatureC,d.minTemperatureC));
        WeatherRepository.WeatherSnapshot current=state.current!=null ? state.current : state.forecast.current;
        double wind=current==null ? Double.NaN : current.windKmh;
        List<HomeDashboardModel.Condition> items=HomeDashboardModel.conditions(wind,hours,days,now);
        container.removeAllViews();
        int gold=GreenTheme.color(R.color.zd_warning);
        for(int i=0;i<items.size();i++){
            HomeDashboardModel.Condition c=items.get(i);
            int tone=c.tone==HomeDashboardModel.Tone.CRITICAL ? RED
                    : c.tone==HomeDashboardModel.Tone.ATTENTION ? gold
                    : c.tone==HomeDashboardModel.Tone.INFO ? GreenTheme.parse("#8FC0E0") : GREEN;
            addHomeConditionRow(container,c,tone,i);
        }
    }

    /** Tahmin gelene kadar üç yer tutucu satır (Yağış · Rüzgâr · üçüncü satır). */
    private void renderHomeConditionPlaceholders(LinearLayout container) {
        container.removeAllViews();
        String[] titles={"Yağış","Rüzgâr","En kuru gün"};
        for(int i=0;i<titles.length;i++){
            HomeDashboardModel.Condition c=new HomeDashboardModel.Condition(titles[i],"…",
                    "Bahçenin hava tahmini hazırlanıyor",HomeDashboardModel.Tone.NORMAL);
            addHomeConditionRow(container,c,BORDER,i);
        }
    }

    private void addHomeConditionRow(LinearLayout container,HomeDashboardModel.Condition c,int tone,int i) {
            int inner=GreenTheme.color(R.color.zd_surface);
            LinearLayout item=row();
            item.setPadding(dp(12),dp(10),dp(12),dp(10));
            item.setBackground(round(inner,14,Color.TRANSPARENT));
            View dot=new View(this);
            GradientDrawable shape=new GradientDrawable();
            shape.setShape(GradientDrawable.OVAL);
            shape.setColor(tone);
            dot.setBackground(shape);
            LinearLayout.LayoutParams dotParams=new LinearLayout.LayoutParams(dp(10),dp(10));
            dotParams.setMargins(0,0,dp(12),0);
            item.addView(dot,dotParams);
            LinearLayout texts=new LinearLayout(this);
            texts.setOrientation(LinearLayout.VERTICAL);
            android.text.SpannableStringBuilder line=new android.text.SpannableStringBuilder(c.title+"  ");
            int start=line.length();
            line.append(c.value);
            line.setSpan(new android.text.style.ForegroundColorSpan(tone),start,line.length(),
                    android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            TextView head=text("",14,TEXT,true);
            head.setText(line);
            texts.addView(head);
            TextView note=text(c.note,12,MUTED,false);
            note.setPadding(0,dp(2),0,0);
            texts.addView(note);
            item.addView(texts,new LinearLayout.LayoutParams(0,-2,1));
            item.setContentDescription(c.title+": "+c.value+". "+c.note);
            LinearLayout.LayoutParams ip=new LinearLayout.LayoutParams(-1,-2);
            if(i>0)ip.setMargins(0,dp(8),0,0);
            container.addView(item,ip);
    }

    private String homeTemp(double value) {
        return Double.isNaN(value) ? "—" : Math.round(value)+"°";
    }

    private void renderHomeRainBars(LinearLayout container,WeatherRepository.WeatherForecast forecast) {
        renderHomeRainBars(container,forecast,false);
    }

    /** placeholder=true: aynı yükseklikte boş 5 sütun (tahmin gelince kart büyümez). */
    private void renderHomeRainBars(LinearLayout container,WeatherRepository.WeatherForecast forecast,boolean placeholder) {
        container.removeAllViews();
        if(placeholder){
            container.setVisibility(View.VISIBLE);
            int inner=GreenTheme.color(R.color.zd_surface);
            for(int i=0;i<5;i++){
                LinearLayout column=new LinearLayout(this);
                column.setOrientation(LinearLayout.VERTICAL);
                column.setGravity(Gravity.CENTER_HORIZONTAL);
                column.addView(text("—",10,MUTED,true));
                FrameLayout well=new FrameLayout(this);
                well.setBackground(round(inner,8,Color.TRANSPARENT));
                LinearLayout.LayoutParams wp=new LinearLayout.LayoutParams(-1,dp(40));
                wp.setMargins(0,dp(4),0,dp(4));
                column.addView(well,wp);
                column.addView(text("—",11,MUTED,true));
                column.addView(text("—/—",10,MUTED,false));
                LinearLayout.LayoutParams cp=new LinearLayout.LayoutParams(0,-2,1);
                if(i>0)cp.setMargins(dp(6),0,0,0);
                container.addView(column,cp);
            }
            container.setContentDescription("Günlük yağış ihtimali yükleniyor");
            return;
        }
        if(forecast==null || forecast.daily.isEmpty()){container.setVisibility(View.GONE);return;}
        container.setVisibility(View.VISIBLE);
        Calendar now=Calendar.getInstance();
        int inner=GreenTheme.color(R.color.zd_surface);
        int rain=GreenTheme.parse("#6FA7CF");
        StringBuilder description=new StringBuilder("Günlük yağış ihtimali: ");
        int count=Math.min(5,forecast.daily.size());
        for(int i=0;i<count;i++){
            WeatherRepository.DailyForecast d=forecast.daily.get(i);
            String day=HomeDashboardModel.shortDay(d.dateIso,now);
            boolean hasRain=!Double.isNaN(d.precipitationProbability);
            String percent=hasRain ? "%"+Math.round(d.precipitationProbability) : "—";
            description.append(day).append(' ').append(percent).append(i<count-1 ? ", " : ".");
            LinearLayout column=new LinearLayout(this);
            column.setOrientation(LinearLayout.VERTICAL);
            column.setGravity(Gravity.CENTER_HORIZONTAL);
            column.addView(text(percent,10,MUTED,true));
            FrameLayout well=new FrameLayout(this);
            well.setBackground(round(inner,8,Color.TRANSPARENT));
            View bar=new View(this);
            bar.setBackground(round(rain,8,Color.TRANSPARENT));
            well.addView(bar,new FrameLayout.LayoutParams(-1,
                    dp(HomeDashboardModel.rainBar(d.precipitationProbability,40)),Gravity.BOTTOM));
            LinearLayout.LayoutParams wp=new LinearLayout.LayoutParams(-1,dp(40));
            wp.setMargins(0,dp(4),0,dp(4));
            column.addView(well,wp);
            column.addView(text(day,11,i==0 ? TEXT : MUTED,true));
            column.addView(text(homeTemp(d.maxTemperatureC)+"/"+homeTemp(d.minTemperatureC),10,MUTED,false));
            LinearLayout.LayoutParams cp=new LinearLayout.LayoutParams(0,-2,1);
            if(i>0)cp.setMargins(dp(6),0,0,0);
            container.addView(column,cp);
        }
        container.setContentDescription(description.toString());
        container.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        for(int i=0;i<container.getChildCount();i++)
            container.getChildAt(i).setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
    }


    private void renderWeatherForecastPanel(
            final LinearLayout panel,
            final WeatherRepository.WeatherForecast forecast,
            final boolean dailyMode
    ) {
        panel.setTag(dailyMode);
        panel.removeAllViews();

        LinearLayout tabs = row();

        tabs.setGravity(
                Gravity.RIGHT
        );

        TextView hourlyTab =
                weatherTab(
                        "24 Saat",
                        !dailyMode
                );

        TextView dailyTab =
                weatherTab(
                        "5 Günlük",
                        dailyMode
                );

        hourlyTab.setOnClickListener(
                v ->
                        renderWeatherForecastPanel(
                                panel,
                                forecast,
                                false
                        )
        );

        dailyTab.setOnClickListener(
                v ->
                        renderWeatherForecastPanel(
                                panel,
                                forecast,
                                true
                        )
        );

        tabs.addView(
                hourlyTab,
                new LinearLayout.LayoutParams(
                        dp(70),
                        dp(24)
                )
        );

        LinearLayout.LayoutParams dtp =
                new LinearLayout.LayoutParams(
                        dp(70),
                        dp(24)
                );

        dtp.setMargins(
                dp(4),
                0,
                0,
                0
        );

        tabs.addView(
                dailyTab,
                dtp
        );

        panel.addView(tabs);

        final LinearLayout detail = row();

        detail.setPadding(
                dp(2),
                0,
                dp(2),
                0
        );

        detail.setBackground(
                round(
                        GreenTheme.parse("#800E2732"),
                        10,
                        GreenTheme.parse("#404B6268")
                )
        );

        HorizontalScrollView scroller =
                new WeatherForecastScrollView(
                        this
                );

        scroller.setHorizontalScrollBarEnabled(
                false
        );

        scroller.setFillViewport(false);

        LinearLayout strip = row();

        strip.setPadding(
                0,
                dp(4),
                0,
                0
        );

        scroller.addView(
                strip,
                new HorizontalScrollView.LayoutParams(
                        -2,
                        -1
                )
        );

        panel.addView(
                scroller,
                new LinearLayout.LayoutParams(
                        -1,
                        dp(92)
                )
        );

        if (!dailyMode) {

            int index = 0;

            for (
                    WeatherRepository.HourlyForecast h :
                    forecast.hourly
            ) {
                final int animationIndex =
                        index++;

                TextView card =
                        weatherHourCard(
                                h,
                                animationIndex == 0
                        );

                card.setOnClickListener(v -> {
                    clearWeatherCardSelection(
                            strip
                    );

                    v.setBackground(
                            round(
                                    GreenTheme.parse("#702B503D"),
                                    10,
                                    GreenTheme.parse("#8CCF91")
                            )
                    );

                    updateHourlyWeatherDetail(
                            detail,
                            h
                    );
                });

                LinearLayout.LayoutParams cp =
                        new LinearLayout.LayoutParams(
                                dp(60),
                                dp(84)
                        );

                if (animationIndex > 0) {
                    cp.setMargins(
                            dp(4),
                            0,
                            0,
                            0
                    );
                }

                strip.addView(
                        card,
                        cp
                );

                card.setAlpha(0f);
                card.setTranslationX(0);

                card.animate()
                        .alpha(1f)
                        .translationX(0)
                        .setDuration(220)
                        .setStartDelay(
                                Math.min(
                                        280,
                                        animationIndex
                                                * 28L
                                )
                        )
                        .start();
            }

            if (!forecast.hourly.isEmpty()) {
                updateHourlyWeatherDetail(
                        detail,
                        forecast.hourly.get(0)
                );
            }

        } else {

            int index = 0;

            for (
                    WeatherRepository.DailyForecast d :
                    forecast.daily
            ) {
                final int animationIndex =
                        index++;

                TextView card =
                        weatherDayCard(
                                d,
                                animationIndex,
                                animationIndex == 0
                        );

                card.setOnClickListener(v -> {
                    clearWeatherCardSelection(
                            strip
                    );

                    v.setBackground(
                            round(
                                    GreenTheme.parse("#702B503D"),
                                    10,
                                    GreenTheme.parse("#8CCF91")
                            )
                    );

                    updateDailyWeatherDetail(
                            detail,
                            d
                    );
                });

                LinearLayout.LayoutParams cp =
                        new LinearLayout.LayoutParams(
                                dp(60),
                                dp(84)
                        );

                if (animationIndex > 0) {
                    cp.setMargins(
                            dp(4),
                            0,
                            0,
                            0
                    );
                }

                strip.addView(
                        card,
                        cp
                );

                card.setAlpha(0f);
                card.setTranslationX(0);

                card.animate()
                        .alpha(1f)
                        .translationX(0)
                        .setDuration(220)
                        .setStartDelay(
                                animationIndex
                                        * 45L
                        )
                        .start();
            }

            if (!forecast.daily.isEmpty()) {
                updateDailyWeatherDetail(
                        detail,
                        forecast.daily.get(0)
                );
            }
        }

        LinearLayout.LayoutParams detailParams =
                new LinearLayout.LayoutParams(
                        -1,
                        dp(38)
                );

        detailParams.setMargins(
                0,
                dp(4),
                0,
                0
        );

        panel.addView(
                detail,
                detailParams
        );
    }

    private TextView weatherTab(
            String label,
            boolean active
    ) {
        TextView tab =
                text(
                        label,
                        10,
                        active
                                ? Color.WHITE
                                : MUTED,
                        true
                );

        tab.setGravity(
                Gravity.CENTER
        );

        tab.setBackground(
                round(
                        active
                                ? GreenTheme.parse("#802B503D")
                                : GreenTheme.parse("#7015303C"),
                        12,
                        active
                                ? GREEN
                                : GreenTheme.color(R.color.zd_border)
                )
        );

        return tab;
    }

    private TextView weatherHourCard(
            WeatherRepository.HourlyForecast h,
            boolean selected
    ) {
        String rain =
                Double.isNaN(
                        h.precipitationProbability
                )
                        ? ""
                        : "\n💧%"
                        + Math.round(
                        h.precipitationProbability
                );

        String temp =
                Double.isNaN(
                        h.temperatureC
                )
                        ? "—"
                        : Math.round(
                        h.temperatureC
                )
                        + "°";

        TextView card =
                text(
                        h.hourLabel
                                + "\n"
                                + h.icon
                                + "\n"
                                + temp
                                + rain,
                        11,
                        Color.WHITE,
                        true
                );

        card.setGravity(
                Gravity.CENTER
        );

        card.setIncludeFontPadding(
                false
        );

        card.setLineSpacing(
                dp(1),
                1f
        );

        card.setPadding(
                0,
                dp(3),
                0,
                dp(3)
        );

        card.setBackground(
                round(
                        selected
                                ? GreenTheme.parse("#702B503D")
                                : GreenTheme.parse("#7815303C"),
                        10,
                        selected
                                ? GreenTheme.parse("#8CCF91")
                                : GreenTheme.parse("#5048636B")
                )
        );

        return card;
    }

    private TextView weatherDayCard(
            WeatherRepository.DailyForecast d,
            int index,
            boolean selected
    ) {
        String max =
                Double.isNaN(
                        d.maxTemperatureC
                )
                        ? "—"
                        : Math.round(
                        d.maxTemperatureC
                )
                        + "°";

        String min =
                Double.isNaN(
                        d.minTemperatureC
                )
                        ? "—"
                        : Math.round(
                        d.minTemperatureC
                )
                        + "°";

        String rain =
                Double.isNaN(
                        d.precipitationProbability
                )
                        ? ""
                        : "\n💧%"
                        + Math.round(
                        d.precipitationProbability
                );

        TextView card =
                text(
                        weatherDayLabel(
                                d.dateIso,
                                index
                        )
                                + "\n"
                                + d.icon
                                + "\n"
                                + max
                                + "/"
                                + min
                                + rain,
                        11,
                        Color.WHITE,
                        true
                );

        card.setGravity(
                Gravity.CENTER
        );

        card.setIncludeFontPadding(
                false
        );

        card.setLineSpacing(
                dp(1),
                1f
        );

        card.setPadding(
                0,
                dp(3),
                0,
                dp(3)
        );

        card.setBackground(
                round(
                        selected
                                ? GreenTheme.parse("#702B503D")
                                : GreenTheme.parse("#7815303C"),
                        10,
                        selected
                                ? GreenTheme.parse("#8CCF91")
                                : GreenTheme.parse("#5048636B")
                )
        );

        return card;
    }

    private void clearWeatherCardSelection(
            LinearLayout strip
    ) {
        for (
                int i = 0;
                i < strip.getChildCount();
                i++
        ) {
            View child =
                    strip.getChildAt(i);

            child.setBackground(
                    round(
                            GreenTheme.parse("#7815303C"),
                            10,
                            GreenTheme.parse("#5048636B")
                    )
            );
        }
    }

    private void updateHourlyWeatherDetail(
            LinearLayout detail,
            WeatherRepository.HourlyForecast h
    ) {
        detail.removeAllViews();

        detail.addView(
                weatherDetailMetric(
                        "Hissedilen",
                        formatWeatherTemp(
                                h.apparentTemperatureC
                        )
                ),
                new LinearLayout.LayoutParams(
                        0,
                        -1,
                        1
                )
        );

        detail.addView(
                weatherDetailMetric(
                        "Rüzgâr",
                        formatWeatherWind(
                                h.windKmh
                        )
                ),
                new LinearLayout.LayoutParams(
                        0,
                        -1,
                        1
                )
        );

        detail.addView(
                weatherDetailMetric(
                        "Nem",
                        formatWeatherPercent(
                                h.humidity
                        )
                ),
                new LinearLayout.LayoutParams(
                        0,
                        -1,
                        1
                )
        );

        detail.addView(
                weatherDetailMetric(
                        "Yağış",
                        formatWeatherPercent(
                                h.precipitationProbability
                        )
                ),
                new LinearLayout.LayoutParams(
                        0,
                        -1,
                        1
                )
        );
    }

    private void updateDailyWeatherDetail(
            LinearLayout detail,
            WeatherRepository.DailyForecast d
    ) {
        detail.removeAllViews();

        detail.addView(
                weatherDetailMetric(
                        "En yüksek",
                        formatWeatherTemp(
                                d.maxTemperatureC
                        )
                ),
                new LinearLayout.LayoutParams(
                        0,
                        -1,
                        1
                )
        );

        detail.addView(
                weatherDetailMetric(
                        "En düşük",
                        formatWeatherTemp(
                                d.minTemperatureC
                        )
                ),
                new LinearLayout.LayoutParams(
                        0,
                        -1,
                        1
                )
        );

        detail.addView(
                weatherDetailMetric(
                        "Yağış",
                        formatWeatherPercent(
                                d.precipitationProbability
                        )
                ),
                new LinearLayout.LayoutParams(
                        0,
                        -1,
                        1
                )
        );

        detail.addView(
                weatherDetailMetric(
                        "Durum",
                        d.condition
                ),
                new LinearLayout.LayoutParams(
                        0,
                        -1,
                        1
                )
        );
    }

    private View weatherDetailMetric(
            String label,
            String value
    ) {
        LinearLayout box =
                new LinearLayout(this);

        box.setOrientation(
                LinearLayout.VERTICAL
        );

        box.setGravity(
                Gravity.CENTER
        );

        box.setPadding(
                dp(2),
                0,
                dp(2),
                0
        );

        TextView l =
                text(
                        label,
                        9,
                        MUTED,
                        false
                );

        l.setGravity(
                Gravity.CENTER
        );

        l.setIncludeFontPadding(false);
        l.setSingleLine(true);

        l.setEllipsize(
                TextUtils.TruncateAt.END
        );

        TextView v =
                text(
                        value,
                        10,
                        Color.WHITE,
                        true
                );

        v.setGravity(
                Gravity.CENTER
        );

        v.setIncludeFontPadding(false);
        v.setSingleLine(true);

        v.setEllipsize(
                TextUtils.TruncateAt.END
        );

        box.addView(l);
        box.addView(v);

        return box;
    }

    private String formatWeatherTemp(
            double value
    ) {
        return Double.isNaN(value)
                ? "—"
                : Math.round(value)
                + "°C";
    }

    private String formatWeatherWind(
            double value
    ) {
        return Double.isNaN(value)
                ? "—"
                : Math.round(value)
                + " km/s";
    }

    private String formatWeatherPercent(
            double value
    ) {
        return Double.isNaN(value)
                ? "—"
                : "%"
                + Math.round(value);
    }

    private String weatherDayLabel(
            String iso,
            int index
    ) {
        if (index == 0) {
            return "Bugün";
        }

        if (TextUtils.isEmpty(iso)) {
            return "Gün "
                    + (index + 1);
        }

        try {
            SimpleDateFormat input =
                    new SimpleDateFormat(
                            "yyyy-MM-dd",
                            Locale.US
                    );

            Date date =
                    input.parse(iso);

            if (date == null) {
                return "Gün "
                        + (index + 1);
            }

            SimpleDateFormat output =
                    new SimpleDateFormat(
                            "EEE",
                            new Locale(
                                    "tr",
                                    "TR"
                            )
                    );

            String day =
                    output.format(date);

            if (day.length() > 0) {
                day =
                        day.substring(
                                0,
                                1
                        ).toUpperCase(
                                new Locale(
                                        "tr",
                                        "TR"
                                )
                        )
                                + day.substring(1);
            }

            return day;

        } catch (Exception ignored) {
            return "Gün "
                    + (index + 1);
        }
    }

    private static final class TodayState {
        GardenTodayAdvisor.Scope scope;
        HomeGardenSnapshot garden;
        LinearLayout container;

        final List<GardenTodayAdvisor.Record> records =
                new ArrayList<>();

        boolean historyAvailable = true;

        WeatherRepository.WeatherSnapshot current;
        WeatherRepository.WeatherForecast forecast;

        Runnable openWeather;
    }

    private TodayState loadTodayState(
            HomeGardenSnapshot garden
    ) {
        TodayState state =
                new TodayState();

        state.garden =
                garden;

        state.scope =
                new GardenTodayAdvisor.Scope(
                        db.getActiveOwnerUid(),
                        db.getActiveSeasonYear(),
                        garden.id
                );

        state.container =
                new LinearLayout(this);

        state.container.setOrientation(
                LinearLayout.VERTICAL
        );

        if (garden.id <= 0) {
            return state;
        }

        boolean owned = false;

        try (
                Cursor gardens =
                        db.getGardens()
        ) {
            while (
                    gardens != null
                            && gardens.moveToNext()
            ) {
                if (
                        getLong(
                                gardens,
                                "id"
                        )
                                == garden.id
                ) {
                    owned = true;
                    break;
                }
            }

        } catch (Exception ignored) {
        }

        if (!owned) {
            state.scope =
                    new GardenTodayAdvisor.Scope(
                            state.scope.owner,
                            state.scope.season,
                            0
                    );

            return state;
        }

        try (
                Cursor operations =
                        db.getGardenOperations(
                                garden.id
                        )
        ) {
            if (operations == null) {
                state.historyAvailable =
                        false;
            }

            while (
                    operations != null
                            && operations.moveToNext()
            ) {
                if (
                        getLong(
                                operations,
                                "garden_id"
                        )
                                != garden.id
                ) {
                    continue;
                }

                state.records.add(
                        new GardenTodayAdvisor.Record(
                                state.scope,
                                getString(
                                        operations,
                                        "type",
                                        ""
                                ).trim(),
                                getString(
                                        operations,
                                        "operation_date",
                                        ""
                                )
                        )
                );
            }

        } catch (Exception e) {
            state.historyAvailable =
                    false;
        }

        try (
                Cursor harvests =
                        db.getGardenHarvests(
                                garden.id
                        )
        ) {
            if (harvests == null) {
                state.historyAvailable =
                        false;
            }

            while (
                    harvests != null
                            && harvests.moveToNext()
            ) {
                if (
                        getLong(
                                harvests,
                                "garden_id"
                        )
                                != garden.id
                ) {
                    continue;
                }

                state.records.add(
                        new GardenTodayAdvisor.Record(
                                state.scope,
                                "Hasat",
                                getString(
                                        harvests,
                                        "harvest_date",
                                        ""
                                )
                        )
                );
            }

        } catch (Exception e) {
            state.historyAvailable =
                    false;
        }

        // Elek kaydı da hasattır: üretici çoğu zaman yalnız elek girer, hasadı ayrıca girmez.
        try (Cursor elek = db.getGardenElekRecords(garden.id)) {
            while (elek != null && elek.moveToNext()) {
                state.records.add(new GardenTodayAdvisor.Record(state.scope, "Hasat",
                        getString(elek, "record_date", "")));
            }
        } catch (Exception ignored) {
            // Elek okunamazsa yalnız hasat kayıtlarıyla devam edilir.
        }

        return state;
    }

    private boolean isTodayCurrent(
            TodayState state
    ) {
        if (isFinishing()
                || activeTodayState != state) {
            return false;
        }

        long selected = 0;

        try {
            selected =
                    Long.parseLong(
                            db.getSetting(
                                    homeActiveGardenSettingKey(),
                                    "0"
                            )
                    );

        } catch (Exception ignored) {
        }

        return state.scope.matches(
                new GardenTodayAdvisor.Scope(
                        db.getActiveOwnerUid(),
                        db.getActiveSeasonYear(),
                        state.scope.garden <= 0
                                ? 0
                                : (selected > 0 ? selected : state.scope.garden)
                )
        );
    }

    private List<GardenTodayAdvisor.Weather>
    todayWeather(
            TodayState state
    ) {
        List<GardenTodayAdvisor.Weather> values =
                new ArrayList<>();

        WeatherRepository.WeatherSnapshot current =
                state.current != null
                        ? state.current
                        : state.forecast == null
                        ? null
                        : state.forecast.current;

        if (current != null) {
            GardenTodayAdvisor.Weather w =
                    new GardenTodayAdvisor.Weather(
                            state.scope,
                            "Şimdi"
                    );

            w.max =
                    current.temperatureC;

            w.min =
                    current.temperatureC;

            w.wind =
                    current.windKmh;

            w.humidity =
                    current.humidity;

            w.rain =
                    current.precipitationProbability;

            values.add(w);
        }

        if (state.forecast != null) {

            for (
                    WeatherRepository.HourlyForecast h :
                    state.forecast.hourly
            ) {
                GardenTodayAdvisor.Weather w =
                        new GardenTodayAdvisor.Weather(
                                state.scope,
                                HomeDashboardModel.whenLabel(
                                        h.timeIso,
                                        Calendar.getInstance()
                                )
                        );

                w.max =
                        h.temperatureC;

                w.min =
                        h.temperatureC;

                w.wind =
                        h.windKmh;

                w.rain =
                        h.precipitationProbability;

                w.humidity =
                        h.humidity;

                values.add(w);
            }

            for (
                    WeatherRepository.DailyForecast d :
                    state.forecast.daily
            ) {
                GardenTodayAdvisor.Weather w =
                        new GardenTodayAdvisor.Weather(
                                state.scope,
                                HomeDashboardModel.whenLabel(
                                        d.dateIso,
                                        Calendar.getInstance()
                                )
                        );

                w.max =
                        d.maxTemperatureC;

                w.min =
                        d.minTemperatureC;

                w.rain =
                        d.precipitationProbability;

                values.add(w);
            }
        }

        return values;
    }

    private void renderTodayRecommendations(
            TodayState state
    ) {
        if (!isTodayCurrent(state)) {
            return;
        }

        String date =
                new SimpleDateFormat(
                        "yyyy-MM-dd",
                        Locale.US
                ).format(
                        new Date()
                );

        List<GardenTodayAdvisor.Recommendation>
                recommendations =
                new GardenTodayAdvisor()
                        .evaluate(
                                state.scope,
                                date,
                                state.records,
                                state.historyAvailable,
                                todayWeather(state)
                        );

        state.container.removeAllViews();

        int gold =
                GreenTheme.color(R.color.zd_warning);

        for (
                GardenTodayAdvisor.Recommendation item :
                recommendations
        ) {
            // Anlık hava zaten hava kartında gösteriliyor.
            if ("current".equals(item.key)) {
                continue;
            }

            LinearLayout card =
                    new LinearLayout(this);

            card.setOrientation(
                    LinearLayout.VERTICAL
            );

            card.setPadding(
                    dp(16),
                    dp(12),
                    dp(16),
                    dp(4)
            );

            card.setBackground(
                    round(
                            CARD,
                            18,
                            BORDER
                    )
            );

            int accent =
                    item.level
                            == GardenTodayAdvisor.Level.CRITICAL
                            ? RED
                            : item.level
                            == GardenTodayAdvisor.Level.WARNING
                            ? gold
                            : "empty".equals(item.key)
                            ? GREEN
                            : MUTED;

            TextView tag =
                    text(
                            HomeDashboardModel.tagFor(item.key),
                            11,
                            accent,
                            true
                    );

            tag.setLetterSpacing(0.08f);

            card.addView(tag);

            TextView title =
                    text(
                            HomeDashboardModel.plainTitle(item.title),
                            16,
                            TEXT,
                            true
                    );

            title.setPadding(
                    0,
                    dp(4),
                    0,
                    0
            );

            card.addView(title);

            TextView description =
                    text(
                            item.message,
                            13,
                            GreenTheme.color(R.color.zd_text_soft),
                            false
                    );

            description.setLineSpacing(
                    dp(2),
                    1f
            );

            description.setPadding(
                    0,
                    dp(4),
                    0,
                    0
            );

            card.addView(description);

            String label =
                    item.action
                            == GardenTodayAdvisor.Action.WEATHER
                            ? "Saatlik tahmin"
                            : item.action
                            == GardenTodayAdvisor.Action.ADD_GARDEN
                            ? "Bahçe ekle"
                            : "Bahçeyi aç";

            TextView action =
                    text(
                            label + "  ›",
                            13,
                            GREEN,
                            true
                    );

            action.setGravity(
                    Gravity.CENTER_VERTICAL
            );

            action.setMinHeight(
                    dp(44)
            );

            action.setOnClickListener(
                    v -> {
                        if (!isTodayCurrent(
                                state
                        )) {
                            return;
                        }

                        if (
                                item.action
                                        == GardenTodayAdvisor.Action.WEATHER
                        ) {
                            if (
                                    state.openWeather
                                            != null
                            ) {
                                state.openWeather.run();
                            }
                        } else if (
                                item.action
                                        == GardenTodayAdvisor.Action.ADD_GARDEN
                        ) {
                            startActivity(
                                    new Intent(
                                            this,
                                            AddGardenActivity.class
                                    )
                            );
                        } else {
                            Intent intent =
                                    new Intent(
                                            this,
                                            GardenDetailActivity.class
                                    );

                            intent.putExtra(
                                    "garden_id",
                                    state.scope.garden
                            );

                            startActivity(
                                    intent
                            );
                        }
                    }
            );

            card.addView(
                    action,
                    new LinearLayout.LayoutParams(
                            -2,
                            -2
                    )
            );

            LinearLayout.LayoutParams params =
                    new LinearLayout.LayoutParams(
                            -1,
                            -2
                    );

            params.setMargins(
                    0,
                    0,
                    0,
                    dp(8)
            );

            state.container.addView(
                    card,
                    params
            );
        }
    }

    private static final String[] HOME_ASSISTANT_QUESTIONS = {
            "Bugün bahçede ne var?",
            "Yarın yağmur yağacak mı?",
            "Son sulama ne zaman?"
    };

    private View buildHomeAssistantChips() {
        LinearLayout box =
                new LinearLayout(this);

        box.setOrientation(
                LinearLayout.VERTICAL
        );

        box.setPadding(
                dp(16),
                dp(10),
                dp(16),
                0
        );

        TextView label =
                text(
                        "ASİSTANA SOR",
                        11,
                        MUTED,
                        true
                );

        label.setLetterSpacing(0.08f);

        box.addView(label);

        HorizontalScrollView scroller =
                new HorizontalScrollView(this);

        scroller.setHorizontalScrollBarEnabled(false);

        LinearLayout chips = row();

        for (int i = 0; i < HOME_ASSISTANT_QUESTIONS.length; i++) {
            final String question =
                    HOME_ASSISTANT_QUESTIONS[i];

            TextView chip =
                    text(
                            question,
                            13,
                            TEXT,
                            true
                    );

            chip.setGravity(
                    Gravity.CENTER_VERTICAL
            );

            chip.setMinHeight(
                    dp(44)
            );

            chip.setPadding(
                    dp(14),
                    0,
                    dp(14),
                    0
            );

            chip.setBackground(
                    round(
                            Color.TRANSPARENT,
                            22,
                            BORDER
                    )
            );

            chip.setContentDescription(
                    "Asistana sor: " + question
            );

            chip.setOnClickListener(
                    v -> askZeytinAssistant(question)
            );

            LinearLayout.LayoutParams cp =
                    new LinearLayout.LayoutParams(
                            -2,
                            -2
                    );

            if (i > 0) {
                cp.setMargins(
                        dp(8),
                        0,
                        0,
                        0
                );
            }

            chips.addView(
                    chip,
                    cp
            );
        }

        scroller.addView(chips);

        LinearLayout.LayoutParams sp =
                new LinearLayout.LayoutParams(
                        -1,
                        -2
                );

        sp.setMargins(
                0,
                dp(8),
                0,
                0
        );

        box.addView(
                scroller,
                sp
        );

        return box;
    }



    private HomeGardenSnapshot loadHomeGardenSnapshot() {
        long preferredId = 0;

        try {
            preferredId =
                    Long.parseLong(
                            db.getSetting(
                                    homeActiveGardenSettingKey(),
                                    "0"
                            )
                    );

        } catch (Exception ignored) {
            preferredId = 0;
        }

        if (preferredId > 0) {
            HomeGardenSnapshot preferred =
                    loadHomeGardenSnapshotById(
                            preferredId
                    );

            if (preferred.id > 0) {
                return preferred;
            }
        }

        if(preferredId<=0 && homeWeather!=null && homeWeather.today!=null
                && homeWeather.key.startsWith(currentUserKey()+"|")) {
            HomeGardenSnapshot previous=loadHomeGardenSnapshotById(homeWeather.today.garden.id);
            if(previous.id>0)return previous;
        }

        Cursor c = null;

        try {
            c =
                    gardenRepository
                            .getGardenSummaries();

            if (c != null
                    && c.moveToFirst()) {

                long firstId =
                        getLong(
                                c,
                                "id"
                        );

                HomeGardenSnapshot first =
                        loadHomeGardenSnapshotById(
                                firstId
                        );

                if (first.id > 0) {
                    db.setSetting(
                            homeActiveGardenSettingKey(),
                            String.valueOf(
                                    first.id
                            )
                    );

                    return first;
                }
            }

        } finally {
            if (c != null) {
                c.close();
            }
        }

        return new HomeGardenSnapshot();
    }

    private HomeGardenSnapshot
    loadHomeGardenSnapshotById(
            long gardenId
    ) {
        HomeGardenSnapshot out =
                new HomeGardenSnapshot();

        if (gardenId <= 0) {
            return out;
        }

        Cursor gardenCursor = null;

        try {
            gardenCursor =
                    gardenRepository
                            .getGardenById(
                                    gardenId
                            );

            if (gardenCursor == null
                    || !gardenCursor.moveToFirst()) {
                return out;
            }

            // Tanıtım modunda yalnız örnek bahçeler görünür (gerçek bahçe adı reklama sızmasın).
            if (TanitimModu.active(this)
                    && !TanitimModu.OWNER.equals(getString(gardenCursor, "owner_uid", ""))) {
                return out;
            }

            out.id =
                    getLong(
                            gardenCursor,
                            "id"
                    );

            out.name =
                    getString(
                            gardenCursor,
                            "name",
                            "Bahçe"
                    );

            out.photoUri =
                    getString(
                            gardenCursor,
                            "photo_uri",
                            ""
                    );

            out.province =
                    getString(
                            gardenCursor,
                            "province",
                            ""
                    );

            out.district =
                    getString(
                            gardenCursor,
                            "district",
                            ""
                    );

            out.neighborhood =
                    getString(
                            gardenCursor,
                            "neighborhood",
                            ""
                    );

        } finally {
            if (gardenCursor != null) {
                gardenCursor.close();
            }
        }

        return out;
    }

    private String homeActiveGardenSettingKey() {
        String userKey =
                currentUserKey();

        if (TextUtils.isEmpty(
                userKey
        )) {
            userKey = "local";
        }

        return HOME_ACTIVE_GARDEN_SETTING
                + ":"
                + userKey;
    }

    private void showHomeGardenPicker(
            long currentGardenId
    ) {
        final ArrayList<Long> ids =
                new ArrayList<>();

        final ArrayList<String> labels =
                new ArrayList<>();

        int checked = -1;

        Cursor c = null;

        try {
            c =
                    gardenRepository
                            .getGardenSummaries();

            while (
                    c != null
                            && c.moveToNext()
            ) {
                long id =
                        getLong(
                                c,
                                "id"
                        );

                String name =
                        getString(
                                c,
                                "name",
                                "Bahçe"
                        );

                ids.add(id);
                labels.add(name);

                if (id == currentGardenId) {
                    checked =
                            ids.size() - 1;
                }
            }

        } finally {
            if (c != null) {
                c.close();
            }
        }

        if (ids.isEmpty()) {
            new AlertDialog.Builder(this)
                    .setTitle("Aktif bahçe")
                    .setMessage(
                            "Hava ve Bugün Yapılacaklar için önce bir bahçe kaydet."
                    )
                    .setPositiveButton(
                            "Bahçe Ekle",
                            (d, w) ->
                                    startActivity(
                                            new Intent(
                                                    this,
                                                    AddGardenActivity.class
                                            )
                                    )
                    )
                    .setNegativeButton(
                            "Kapat",
                            null
                    )
                    .show();

            return;
        }

        final int selected =
                checked;

        AlertDialog dialog =
                new AlertDialog.Builder(this)
                        .setTitle(
                                "Aktif bahçeyi seç"
                        )
                        .setSingleChoiceItems(
                                labels.toArray(
                                        new String[0]
                                ),
                                selected,
                                null
                        )
                        .setNegativeButton(
                                "Vazgeç",
                                null
                        )
                        .create();

        dialog.setOnShowListener(
                ignored ->
                        dialog.getListView()
                                .setOnItemClickListener(
                                        (
                                                parent,
                                                view,
                                                position,
                                                id
                                        ) -> {
                                            long gardenId =
                                                    ids.get(
                                                            position
                                                    );

                                            db.setSetting(
                                                    homeActiveGardenSettingKey(),
                                                    String.valueOf(
                                                            gardenId
                                                    )
                                            );

                                            dialog.dismiss();

                                            refreshCurrentSection();
                                        }
                                )
        );

        dialog.show();
    }


    private long daysSince(
            String rawDate
    ) {
        if (TextUtils.isEmpty(
                rawDate
        )) {
            return -1;
        }

        String[] formats = {
                "yyyy-MM-dd",
                "dd.MM.yyyy",
                "dd/MM/yyyy"
        };

        for (String f : formats) {
            try {
                SimpleDateFormat sdf =
                        new SimpleDateFormat(
                                f,
                                new Locale(
                                        "tr",
                                        "TR"
                                )
                        );

                sdf.setLenient(false);

                Date d =
                        sdf.parse(
                                rawDate.trim()
                        );

                if (d != null) {
                    return Math.max(
                            0,
                            (
                                    System.currentTimeMillis()
                                            - d.getTime()
                            )
                                    / 86400000L
                    );
                }

            } catch (Exception ignored) {
            }
        }

        return -1;
    }

    private String dayGreeting() {
        int hour =
                Calendar.getInstance()
                        .get(
                                Calendar.HOUR_OF_DAY
                        );

        if (hour < 11) {
            return "Günaydın";
        }

        if (hour < 18) {
            return "İyi günler";
        }

        return "İyi akşamlar";
    }


    /**
     * Aktif bahçenin bölgesinin güncel elek fiyatı (son 3/7/30 gün ortadaki fiyat; telefondaki önbellekten).
     * Önbellek yoksa ya da eskiyse arka planda yenilenir; karşılaştırma bir sonraki açılışta görünür.
     */
    private double[] homeRegionPrices(HomeGardenSnapshot garden) {
        String key = MarketCloudRepository.regionKeyOf(garden.district, garden.province);
        if (key.isEmpty()) return null;
        String cached = CurrentPriceStore.cached(this, key);
        if (cached == null) {
            try {
                FirebaseUser u = FirebaseAuth.getInstance().getCurrentUser();
                if (u != null) new MarketCloudRepository(db, u.getUid()).loadCurrentPrices(db.getActiveSeasonYear(), key,
                        (json, error) -> { if (json != null) CurrentPriceStore.save(this, key, json); });
            } catch (RuntimeException ignored) { }
            return null;
        }
        CurrentPrices.Entry[] e = CurrentPrices.parse(cached);
        double[] out = new double[6];
        for (int i = 0; i < 6; i++) out[i] = e[i] == null ? 0 : e[i].price;
        return out;
    }

    /** Kullanıcının kendi elek kayıtlarından sınıf sınıf kg, tutar ve kayıt sayısı (bu sezon, bu hesap). */
    private List<HomeSummaryModel.GradePrice> loadOwnGradePrices() {
        List<HomeSummaryModel.GradePrice> out = new ArrayList<>();
        for (int g = 0; g < HomeSummaryModel.GRADE_CODES.length; g++) {
            HomeSummaryModel.GradePrice item = new HomeSummaryModel.GradePrice();
            item.label = HomeSummaryModel.GRADE_LABELS[g];
            java.util.Set<Long> records = new java.util.HashSet<>();
            Cursor c = null;
            try {
                c = marketRepository.getScopedOwnSalesByGrade(HomeSummaryModel.GRADE_CODES[g]);
                while (c != null && c.moveToNext()) {
                    double kg = getDouble(c, "kg");
                    item.kg += kg;
                    item.revenue += kg * getDouble(c, "price_per_kg");
                    records.add((long) getInt(c, "sale_id"));
                }
            } catch (RuntimeException ignored) {
            } finally {
                if (c != null) c.close();
            }
            item.records = records.size();
            out.add(item);
        }
        return out;
    }

    private void openOperationForGarden(
            String type,
            long gardenId
    ) {
        Intent i =
                new Intent(
                        this,
                        NewOperationActivity.class
                );

        i.putExtra(
                "operation_type",
                type
        );

        if (gardenId > 0) {
            i.putExtra(
                    "garden_id",
                    gardenId
            );
        }

        startActivity(i);
    }

    private void openHarvestForGarden(
            long gardenId
    ) {
        Intent i =
                new Intent(
                        this,
                        HarvestActivity.class
                );

        if (gardenId > 0) {
            i.putExtra(
                    "garden_id",
                    gardenId
            );
        }

        startActivity(i);
    }


    private static class HomeGardenSnapshot {
        long id;
        String name = "Bahçe";
        String photoUri = "";
        String province = "";
        String district = "";
        String neighborhood = "";
    }


    // =========================================================
    // BAHÇELER
    // =========================================================

    // =========================================================
    // BAHÇELERİM (kabul edilen tasarım, 13.10.2026)
    // Sezon özeti, kayıt uyarısı, sıralama ve bahçe kartları.
    // Hesaplamalar GardenListModel'dedir (host testli).
    // =========================================================

    private static final String GARDENS_SORT_SETTING = "gardens_sort";

    private View buildGardensSection() {
        ScrollView scroll = scroll();
        LinearLayout body = pageBody();
        scroll.addView(body);

        final Calendar now = Calendar.getInstance();
        List<GardenListModel.Item> gardens = new ArrayList<>();
        Cursor c = null;
        try {
            c = gardenRepository.getGardenSummaries();
            while (c != null && c.moveToNext()) {
                GardenListModel.Item g = new GardenListModel.Item();
                g.id = getLong(c, "id");
                g.name = getString(c, "name", "Bahçe");
                g.variety = getString(c, "variety", "");
                g.trees = getInt(c, "tree_count");
                g.age = getInt(c, "age");
                g.lastOperation = getString(c, "last_operation", "");
                g.lastOperationDate = getString(c, "last_operation_date", "");
                g.lastHarvestDate = getString(c, "last_harvest_date", "");
                g.photoUri = getString(c, "photo_uri", "");
                // Hasat kaydı girilmeyen günler elekten gelir (aynı gün çift sayılmaz): Elek ekranıyla tutarlı.
                g.harvestKg = getDouble(c, "harvest_with_elek");
                g.cost = getDouble(c, "total_cost");
                gardens.add(g);
            }
        } finally {
            if (c != null) {
                c.close();
            }
        }

        // Ana Sayfa'daki aktif bahçe; ayar boşsa Ana Sayfa ilk bahçeyi seçer.
        long activeId = 0;
        try {
            activeId = Long.parseLong(db.getSetting(homeActiveGardenSettingKey(), "0"));
        } catch (Exception ignored) {
        }
        boolean activeExists = false;
        for (GardenListModel.Item g : gardens) activeExists |= g.id == activeId;
        if (!activeExists) {
            activeId = 0;
            List<GardenListModel.Item> byName = GardenListModel.sort(gardens, GardenListModel.Sort.NAME, 0, now);
            if (!byName.isEmpty()) activeId = byName.get(0).id;
        }

        // Başlık
        LinearLayout header = row();
        header.setGravity(Gravity.BOTTOM);
        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        TextView overline = text(
                HomeDashboardModel.gardensOverline(db.getActiveSeasonYear(), gardens.size()),
                11, MUTED, true);
        overline.setLetterSpacing(0.08f);
        titles.addView(overline);
        TextView title = text("Bahçelerim", 24, TEXT, true);
        title.setPadding(0, dp(3), 0, 0);
        titles.addView(title);
        header.addView(titles, new LinearLayout.LayoutParams(0, -2, 1));
        TextView add = text("+ Bahçe ekle", 14, GREEN, true);
        add.setGravity(Gravity.CENTER);
        add.setMinHeight(dp(44));
        add.setPadding(dp(16), 0, dp(16), 0);
        add.setBackground(round(CARD, 22, BORDER));
        add.setContentDescription("Yeni bahçe ekle");
        add.setOnClickListener(v -> startActivity(new Intent(this, AddGardenActivity.class)));
        header.addView(add, new LinearLayout.LayoutParams(-2, -2));
        body.addView(header);

        if (gardens.isEmpty()) {
            LinearLayout.LayoutParams ep = new LinearLayout.LayoutParams(-1, -2);
            ep.setMargins(0, dp(16), 0, 0);
            body.addView(emptyCard(
                    "Henüz bahçe yok",
                    "İlk bahçeni ekleyerek Zeytin Defteri'ni kullanmaya başla."), ep);
            body.addView(gardensRemindersRow(), gardensBlockParams(12));
            return scroll;
        }

        body.addView(gardensSummaryCard(gardens), gardensBlockParams(16));

        int stale = GardenListModel.staleCount(gardens, now);
        if (stale > 0) {
            body.addView(gardensStaleRow(stale), gardensBlockParams(12));
        }

        body.addView(gardensRemindersRow(), gardensBlockParams(12));

        GardenListModel.Sort sort = GardenListModel.parseSort(db.getSetting(GARDENS_SORT_SETTING, "ACTIVE"));
        body.addView(gardensSortChips(sort), gardensBlockParams(16));

        List<GardenListModel.Item> ordered = GardenListModel.sort(gardens, sort, activeId, now);
        for (int i = 0; i < ordered.size(); i++) {
            GardenListModel.Item g = ordered.get(i);
            View card = gardenCard(g, g.id == activeId, now);
            body.addView(card, gardensBlockParams(i == 0 ? 12 : 10));
        }
        return scroll;
    }

    private LinearLayout.LayoutParams gardensBlockParams(int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.setMargins(0, dp(top), 0, 0);
        return p;
    }

    private void refreshGardensKeepingScroll() {
        int y = 0;
        if (contentHost != null && contentHost.getChildCount() > 0
                && contentHost.getChildAt(0) instanceof ScrollView) {
            y = contentHost.getChildAt(0).getScrollY();
        }
        refreshCurrentSection();
        final int target = y;
        if (target > 0 && contentHost != null && contentHost.getChildCount() > 0
                && contentHost.getChildAt(0) instanceof ScrollView) {
            final ScrollView s = (ScrollView) contentHost.getChildAt(0);
            // Yeni sayfa ilk kez çizilmeden ÖNCE eski konuma kaydır: post() ile bir kare en üstte görünüyor,
            // filtre/sekme değişince sayfa "atlıyordu".
            s.getViewTreeObserver().addOnPreDrawListener(new android.view.ViewTreeObserver.OnPreDrawListener() {
                @Override public boolean onPreDraw() {
                    if (s.getViewTreeObserver().isAlive()) s.getViewTreeObserver().removeOnPreDrawListener(this);
                    if (s.getParent() != contentHost) return true;
                    int content = s.getChildCount() > 0 ? s.getChildAt(0).getHeight() : 0;
                    s.scrollTo(0, Math.min(target, Math.max(0, content - s.getHeight())));
                    return true;
                }
            });
        }
    }

    private View gardensSummaryCard(List<GardenListModel.Item> gardens) {
        int gold = GreenTheme.color(R.color.zd_warning);
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(16), dp(12), dp(16), dp(16));
        card.setBackground(round(CARD, 20, BORDER));

        LinearLayout head = row();
        TextView label = text("SEZON ÖZETİ", 11, MUTED, true);
        label.setLetterSpacing(0.08f);
        head.addView(label, new LinearLayout.LayoutParams(0, -2, 1));
        TextView report = text("Rapor  ›", 13, GREEN, true);
        report.setGravity(Gravity.CENTER_VERTICAL);
        report.setMinHeight(dp(44));
        report.setPadding(dp(8), 0, 0, 0);
        report.setContentDescription("Sezon raporunu aç");
        report.setOnClickListener(v -> startActivity(new Intent(this, GardenAnalyticsActivity.class)));
        head.addView(report, new LinearLayout.LayoutParams(-2, -2));
        card.addView(head);

        double harvest = GardenListModel.totalHarvest(gardens);
        double cost = GardenListModel.totalCost(gardens);
        double perKg = GardenListModel.costPerKg(cost, harvest);
        card.addView(text("Kilogram başına maliyet", 12, MUTED, false));
        TextView value = text(GardenListModel.formatCostPerKg(perKg), 28, Double.isNaN(perKg) ? TEXT : gold, true);
        value.setPadding(0, dp(2), 0, 0);
        card.addView(value);
        TextView note = text(Double.isNaN(perKg)
                        ? "Hasat ve masraf kaydı girildikçe hesaplanır."
                        : "Bu sezonun masrafı ÷ hasadı",
                12, MUTED, false);
        note.setPadding(0, dp(2), 0, 0);
        card.addView(note);

        LinearLayout stats = row();
        stats.setGravity(Gravity.TOP);
        int trees = GardenListModel.totalTrees(gardens);
        stats.addView(gardenStat("Ağaç", trees > 0 ? String.valueOf(trees) : "—", TEXT),
                new LinearLayout.LayoutParams(0, -2, 1));
        LinearLayout.LayoutParams second = new LinearLayout.LayoutParams(0, -2, 1);
        second.setMargins(dp(8), 0, 0, 0);
        stats.addView(gardenStat("Hasat", harvest > 0 ? fmtKg(harvest) : "—", TEXT), second);
        LinearLayout.LayoutParams third = new LinearLayout.LayoutParams(0, -2, 1);
        third.setMargins(dp(8), 0, 0, 0);
        stats.addView(gardenStat("Masraf", cost > 0 ? fmtTl(cost) : "—", TEXT), third);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(-1, -2);
        sp.setMargins(0, dp(12), 0, 0);
        card.addView(stats, sp);

        card.setContentDescription("Sezon özeti. Kilogram başına maliyet "
                + GardenListModel.formatCostPerKg(perKg) + ". Ağaç " + (trees > 0 ? trees : "yok")
                + ", hasat " + (harvest > 0 ? fmtKg(harvest) : "yok")
                + ", masraf " + (cost > 0 ? fmtTl(cost) : "yok") + ".");
        return card;
    }

    private View gardensStaleRow(int count) {
        int gold = GreenTheme.color(R.color.zd_warning);
        LinearLayout row = row();
        row.setPadding(dp(14), dp(10), dp(14), dp(10));
        row.setMinimumHeight(dp(52));
        row.setBackground(round(GreenTheme.color(R.color.zd_surface), 16, (gold & 0x00FFFFFF) | 0x66000000));
        row.setClickable(true);
        row.setFocusable(true);
        View dot = new View(this);
        GradientDrawable shape = new GradientDrawable();
        shape.setShape(GradientDrawable.OVAL);
        shape.setColor(gold);
        dot.setBackground(shape);
        LinearLayout.LayoutParams dotParams = new LinearLayout.LayoutParams(dp(10), dp(10));
        dotParams.setMargins(0, 0, dp(12), 0);
        row.addView(dot, dotParams);
        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.addView(text(GardenListModel.staleText(count), 14, TEXT, true));
        TextView sub = text(GardenTodayAdvisor.RECORD_REVIEW_DAYS + " günden uzun süredir kayıt girilmemiş", 12, MUTED, false);
        sub.setPadding(0, dp(2), 0, 0);
        texts.addView(sub);
        row.addView(texts, new LinearLayout.LayoutParams(0, -2, 1));
        row.addView(text("›", 22, gold, true), new LinearLayout.LayoutParams(-2, -2));
        row.setContentDescription(GardenListModel.staleText(count) + ". Bu bahçeleri öne almak için dokun.");
        row.setOnClickListener(v -> {
            db.setSetting(GARDENS_SORT_SETTING, GardenListModel.Sort.STALE.name());
            refreshGardensKeepingScroll();
        });
        return row;
    }

    private View gardensRemindersRow() {
        LinearLayout reminders = row();
        reminders.setPadding(dp(14), dp(12), dp(14), dp(12));
        reminders.setMinimumHeight(dp(64));
        reminders.setBackground(round(CARD, 20, BORDER));
        reminders.setClickable(true);
        reminders.setFocusable(true);
        reminders.setContentDescription(
                "Hatırlatmalar. Sulama, gübreleme ve diğer işlerini zamanında hatırla. Açmak için dokun.");
        ImageView bell = new ImageView(this);
        bell.setImageResource(R.drawable.ic_bell_line);
        bell.setColorFilter(GREEN);
        bell.setPadding(dp(9), dp(9), dp(9), dp(9));
        bell.setBackground(round(GreenTheme.color(R.color.zd_surface), 12, Color.TRANSPARENT));
        bell.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        reminders.addView(bell, new LinearLayout.LayoutParams(dp(40), dp(40)));
        LinearLayout reminderText = new LinearLayout(this);
        reminderText.setOrientation(LinearLayout.VERTICAL);
        reminderText.setPadding(dp(12), 0, dp(8), 0);
        reminderText.addView(text("Hatırlatmalar", 15, TEXT, true));
        TextView reminderSubtitle = text("Sulama, gübreleme ve diğer işlerini zamanında hatırla", 12, MUTED, false);
        reminderSubtitle.setPadding(0, dp(2), 0, 0);
        reminderText.addView(reminderSubtitle);
        reminders.addView(reminderText, new LinearLayout.LayoutParams(0, -2, 1f));
        reminders.addView(text("›", 24, GREEN, true), new LinearLayout.LayoutParams(-2, -2));
        reminders.setOnClickListener(v -> startActivity(
                new Intent(ProducerFeedActivity.this, RemindersActivity.class)));
        return reminders;
    }

    private View gardensSortChips(GardenListModel.Sort selected) {
        HorizontalScrollView scroller = new HorizontalScrollView(this);
        scroller.setHorizontalScrollBarEnabled(false);
        LinearLayout chips = row();
        GardenListModel.Sort[] sorts = {
                GardenListModel.Sort.ACTIVE, GardenListModel.Sort.NAME,
                GardenListModel.Sort.YIELD, GardenListModel.Sort.STALE};
        String[] labels = {"Aktif önce", "Ada göre", "Verime göre", "Kayıt bekleyen"};
        for (int i = 0; i < sorts.length; i++) {
            final GardenListModel.Sort sort = sorts[i];
            boolean on = sort == selected;
            TextView chip = text(labels[i], 12, on ? GREEN : MUTED, true);
            chip.setGravity(Gravity.CENTER);
            chip.setMinHeight(dp(40));
            chip.setPadding(dp(14), 0, dp(14), 0);
            chip.setBackground(round(on ? GREEN_SOFT : Color.TRANSPARENT, 20, on ? GREEN : BORDER));
            chip.setSelected(on);
            chip.setContentDescription("Sırala: " + labels[i] + (on ? ", seçili" : ""));
            chip.setOnClickListener(v -> {
                if (sort == selected) return;
                db.setSetting(GARDENS_SORT_SETTING, sort.name());
                refreshGardensKeepingScroll();
            });
            LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-2, -2);
            if (i > 0) cp.setMargins(dp(8), 0, 0, 0);
            chips.addView(chip, cp);
        }
        scroller.addView(chips);
        return scroller;
    }

    private View gardenCard(final GardenListModel.Item g, boolean active, Calendar now) {
        int gold = GreenTheme.color(R.color.zd_warning);
        int inner = GreenTheme.color(R.color.zd_surface);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(14), dp(14), dp(14), dp(10));
        card.setBackground(round(CARD, 20, active ? GreenTheme.color(R.color.zd_green_chip) : BORDER));
        card.setClickable(true);
        card.setFocusable(true);

        // Üst satır: görsel, ad + meta, (aktif bahçede) hava
        LinearLayout top = row();
        if (!TextUtils.isEmpty(g.photoUri)) {
            ImageView image = new ImageView(this);
            image.setScaleType(ImageView.ScaleType.CENTER_CROP);
            image.setClipToOutline(true);
            image.setBackground(round(inner, 14, Color.TRANSPARENT));
            image.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            try {
                Glide.with(this).load(g.photoUri)
                        .placeholder(R.drawable.ic_olive_logo)
                        .error(R.drawable.ic_olive_logo)
                        .centerCrop().into(image);
            } catch (Exception e) {
                image.setImageResource(R.drawable.ic_olive_logo);
            }
            top.addView(image, new LinearLayout.LayoutParams(dp(56), dp(56)));
        } else {
            ImageView tile = new ImageView(this);
            tile.setImageResource(R.drawable.ic_olive_logo);
            tile.setPadding(dp(12), dp(12), dp(12), dp(12));
            tile.setBackground(round(inner, 14, Color.TRANSPARENT));
            tile.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            top.addView(tile, new LinearLayout.LayoutParams(dp(56), dp(56)));
        }

        LinearLayout info = new LinearLayout(this);
        info.setOrientation(LinearLayout.VERTICAL);
        info.setPadding(dp(12), 0, dp(6), 0);
        LinearLayout nameRow = row();
        TextView name = text(g.name, 17, TEXT, true);
        name.setMaxLines(2);
        name.setEllipsize(TextUtils.TruncateAt.END);
        nameRow.addView(name, new LinearLayout.LayoutParams(0, -2, 1));
        if (active) {
            TextView badge = text("AKTİF", 10, gold, true);
            badge.setLetterSpacing(0.08f);
            badge.setPadding(dp(7), dp(3), dp(7), dp(3));
            badge.setBackground(round(inner, 8, Color.TRANSPARENT));
            LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-2, -2);
            bp.setMargins(dp(6), 0, 0, 0);
            nameRow.addView(badge, bp);
        }
        info.addView(nameRow);
        TextView meta = text(HomeDashboardModel.gardenMeta(g.variety, g.trees, g.age), 13, MUTED, false);
        meta.setPadding(0, dp(3), 0, 0);
        info.addView(meta);
        top.addView(info, new LinearLayout.LayoutParams(0, -2, 1));

        String weatherText = "";
        if (active && homeWeather != null && homeWeather.today != null
                && homeWeather.today.garden != null && homeWeather.today.garden.id == g.id
                && homeWeather.current != null) {
            WeatherRepository.WeatherSnapshot w = homeWeather.current;
            LinearLayout weather = new LinearLayout(this);
            weather.setOrientation(LinearLayout.VERTICAL);
            weather.setGravity(Gravity.RIGHT);
            weather.addView(text(Math.round(w.temperatureC) + "°", 15, TEXT, true));
            double rain = w.precipitationProbability;
            if (Double.isNaN(rain) && homeWeather.forecast != null && !homeWeather.forecast.daily.isEmpty()) {
                rain = homeWeather.forecast.daily.get(0).precipitationProbability;
            }
            if (!Double.isNaN(rain)) {
                weather.addView(text("Yağış %" + Math.round(rain), 11, GreenTheme.parse("#8FC0E0"), true));
            }
            weatherText = " Şimdi " + Math.round(w.temperatureC) + " derece"
                    + (Double.isNaN(rain) ? "." : ", yağış ihtimali yüzde " + Math.round(rain) + ".");
            top.addView(weather, new LinearLayout.LayoutParams(-2, -2));
        }
        card.addView(top);

        // Göstergeler
        double yield = GardenListModel.yieldPerTree(g.harvestKg, g.trees);
        LinearLayout stats = row();
        stats.setGravity(Gravity.TOP);
        stats.addView(gardenStat("Hasat", g.harvestKg > 0 ? fmtKg(g.harvestKg) : "—", TEXT),
                new LinearLayout.LayoutParams(0, -2, 1));
        LinearLayout.LayoutParams second = new LinearLayout.LayoutParams(0, -2, 1);
        second.setMargins(dp(8), 0, 0, 0);
        stats.addView(gardenStat("Verim", GardenListModel.formatYield(yield), Double.isNaN(yield) ? TEXT : GREEN), second);
        LinearLayout.LayoutParams third = new LinearLayout.LayoutParams(0, -2, 1);
        third.setMargins(dp(8), 0, 0, 0);
        stats.addView(gardenStat("Masraf", g.cost > 0 ? fmtTl(g.cost) : "—", TEXT), third);
        LinearLayout.LayoutParams statsParams = new LinearLayout.LayoutParams(-1, -2);
        statsParams.setMargins(0, dp(12), 0, 0);
        card.addView(stats, statsParams);

        // Alt satır: son kayıt, Ana Sayfa'da göster, + İşlem
        GardenListModel.Activity activity = GardenListModel.lastActivity(g, now);
        boolean stale = GardenListModel.isStale(g, now);
        LinearLayout bottom = row();
        LinearLayout last = new LinearLayout(this);
        last.setOrientation(LinearLayout.VERTICAL);
        last.addView(text("Son kayıt", 11, MUTED, false));
        LinearLayout lastRow = row();
        TextView lastValue = text(activity.label, 13, TEXT, true);
        lastValue.setSingleLine(true);
        lastValue.setEllipsize(TextUtils.TruncateAt.END);
        lastRow.addView(lastValue, new LinearLayout.LayoutParams(-2, -2));
        if (stale) {
            TextView waiting = text("Kayıt bekliyor", 10, BG, true);
            waiting.setPadding(dp(6), dp(2), dp(6), dp(2));
            waiting.setBackground(round(gold, 6, Color.TRANSPARENT));
            LinearLayout.LayoutParams wp = new LinearLayout.LayoutParams(-2, -2);
            wp.setMargins(dp(6), 0, 0, 0);
            lastRow.addView(waiting, wp);
        }
        last.addView(lastRow);
        bottom.addView(last, new LinearLayout.LayoutParams(0, -2, 1));

        if (!active) {
            TextView show = text("Ana Sayfa'da göster", 12, MUTED, true);
            show.setGravity(Gravity.CENTER);
            show.setMinHeight(dp(44));
            show.setPadding(dp(8), 0, dp(8), 0);
            show.setContentDescription(g.name + " bahçesini Ana Sayfa'da göster");
            show.setOnClickListener(v -> {
                db.setSetting(homeActiveGardenSettingKey(), String.valueOf(g.id));
                Toast.makeText(this, "Ana Sayfa'da artık " + g.name + " gösteriliyor.", Toast.LENGTH_SHORT).show();
                refreshGardensKeepingScroll();
            });
            bottom.addView(show, new LinearLayout.LayoutParams(-2, -2));
        }

        TextView addOperation = text("+ İşlem", 13, GREEN, true);
        addOperation.setGravity(Gravity.CENTER);
        addOperation.setMinHeight(dp(40));
        addOperation.setPadding(dp(14), 0, dp(14), 0);
        addOperation.setBackground(round(GREEN_SOFT, 20, GreenTheme.color(R.color.zd_green_chip)));
        addOperation.setContentDescription(g.name + " için işlem ekle");
        addOperation.setOnClickListener(v -> showGardenOperationMenu(g));
        LinearLayout.LayoutParams ap = new LinearLayout.LayoutParams(-2, -2);
        ap.setMargins(dp(4), 0, 0, 0);
        bottom.addView(addOperation, ap);
        LinearLayout.LayoutParams bottomParams = new LinearLayout.LayoutParams(-1, -2);
        bottomParams.setMargins(0, dp(10), 0, 0);
        card.addView(bottom, bottomParams);

        card.setContentDescription(g.name + ". " + HomeDashboardModel.gardenMeta(g.variety, g.trees, g.age)
                + ". Bu sezon hasat " + (g.harvestKg > 0 ? fmtKg(g.harvestKg) : "yok")
                + ", verim " + GardenListModel.formatYield(yield)
                + ", masraf " + (g.cost > 0 ? fmtTl(g.cost) : "yok")
                + ". Son kayıt " + activity.label + (stale ? ", kayıt bekliyor" : "")
                + (active ? ". Ana Sayfa'da gösterilen bahçe." : ".") + weatherText + " Açmak için dokun.");
        card.setOnClickListener(v -> {
            Intent i = new Intent(this, GardenDetailActivity.class);
            i.putExtra("garden_id", g.id);
            startActivity(i);
        });
        return card;
    }

    private void showGardenOperationMenu(final GardenListModel.Item g) {
        final String[] types = {"Sulama", "Gübreleme", "İlaçlama", "Hasat"};
        new AlertDialog.Builder(this)
                .setTitle(g.name + " · İşlem ekle")
                .setItems(types, (dialog, which) -> {
                    if ("Hasat".equals(types[which])) {
                        openHarvestForGarden(g.id);
                    } else {
                        openOperationForGarden(types[which], g.id);
                    }
                })
                .setNegativeButton("Vazgeç", null)
                .show();
    }

    private View gardenStat(String label, String value, int valueColor) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(10), dp(8), dp(10), dp(8));
        box.setBackground(round(GreenTheme.color(R.color.zd_surface), 12, Color.TRANSPARENT));
        box.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        box.addView(text(label, 11, MUTED, false));
        TextView v = text(value, 13, valueColor, true);
        v.setSingleLine(true);
        v.setEllipsize(TextUtils.TruncateAt.END);
        v.setPadding(0, dp(2), 0, 0);
        box.addView(v);
        return box;
    }
    // =========================================================
    // ELEK SEKMESİ (özet sayfası, alt menü görünür)
    // Rakamlar Geçmiş ekranıyla aynı sorgudan gelir (ElekRepository archive*).
    // Kayıt formu ElekActivity'de tam ekran açılır.
    // =========================================================

    private static final String ELEK_FILTER_SETTING = "elek_overview_garden";
    private static final String[] ELEK_GRADE_COLUMNS =
            {"double_kg", "grade1_kg", "grade2_kg", "grade3_kg", "grade4_kg", "oil_kg"};

    private static final class ElekRow {
        long id;
        String date = "", garden = "";
        double kg, revenue, mixedKg;
        final double[] grades = new double[6];
    }

    private int[] elekGradeColors() {
        return new int[]{
                GreenTheme.color(R.color.elek_badge_double),
                GreenTheme.color(R.color.elek_badge_one),
                GreenTheme.color(R.color.elek_badge_two),
                GreenTheme.color(R.color.elek_badge_three),
                GreenTheme.color(R.color.elek_badge_four),
                GreenTheme.color(R.color.elek_badge_oil)
        };
    }

    private View buildElekSection() {
        ScrollView scroll = scroll();
        LinearLayout body = pageBody();
        scroll.addView(body);

        final int season = db.getActiveSeasonYear();
        final String owner = db.getActiveOwnerUid();
        ElekRepository elekRepository = new ElekRepository(db);

        // Bahçeler (filtre çipleri için)
        List<long[]> gardenIds = new ArrayList<>();
        List<String> gardenNames = new ArrayList<>();
        Cursor gc = null;
        try {
            gc = gardenRepository.getGardenSummaries();
            while (gc != null && gc.moveToNext()) {
                gardenIds.add(new long[]{getLong(gc, "id")});
                gardenNames.add(getString(gc, "name", "Bahçe"));
            }
        } finally {
            if (gc != null) gc.close();
        }

        long filter = -1;
        try {
            filter = Long.parseLong(db.getSetting(ELEK_FILTER_SETTING, "-1"));
        } catch (Exception ignored) {
        }
        boolean filterExists = filter == -1;
        for (long[] id : gardenIds) filterExists |= id[0] == filter;
        if (!filterExists) filter = -1;

        // Kayıtlar (aynı arşiv sorgusu; tarih sırasına göre)
        List<ElekRow> rows = new ArrayList<>();
        Cursor rc = null;
        try {
            rc = elekRepository.getArchiveRecords(season, filter, owner);
            while (rc != null && rc.moveToNext()) {
                ElekRow r = new ElekRow();
                r.id = getLong(rc, "record_id");
                r.date = getString(rc, "record_date", "");
                r.garden = getString(rc, "garden_name", "-");
                r.kg = getDouble(rc, "total_kg");
                r.revenue = getDouble(rc, "total_revenue");
                for (int i = 0; i < ELEK_GRADE_COLUMNS.length; i++) r.grades[i] = getDouble(rc, ELEK_GRADE_COLUMNS[i]);
                r.mixedKg = getDouble(rc, "mixed_kg");
                rows.add(r);
            }
        } catch (Exception ignored) {
        } finally {
            if (rc != null) rc.close();
        }

        final long archiveFilter = filter;
        double totalKg = 0, totalRevenue = 0;
        double[] seasonGrades = new double[6];
        for (ElekRow r : rows) {
            totalKg += r.kg;
            totalRevenue += r.revenue;
            for (int i = 0; i < 6; i++) seasonGrades[i] += r.grades[i];
        }

        // Başlık
        LinearLayout header = row();
        header.setGravity(Gravity.BOTTOM);
        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        TextView overline = text(season + " SEZONU · " + ElekInsights.recordCountOverline(rows.size()), 11, MUTED, true);
        overline.setLetterSpacing(0.08f);
        titles.addView(overline);
        TextView title = text("Elek", 24, TEXT, true);
        title.setPadding(0, dp(3), 0, 0);
        titles.addView(title);
        header.addView(titles, new LinearLayout.LayoutParams(0, -2, 1));
        TextView history = text("Geçmiş", 14, GREEN, true);
        history.setGravity(Gravity.CENTER);
        history.setMinHeight(dp(44));
        history.setPadding(dp(16), 0, dp(16), 0);
        history.setBackground(round(CARD, 22, BORDER));
        history.setContentDescription("Elek geçmişini aç");
        history.setOnClickListener(v -> startActivity(new Intent(this, ElekArchiveActivity.class)
                .putExtra(ElekArchiveActivity.EXTRA_GARDEN_ID, archiveFilter)));
        header.addView(history, new LinearLayout.LayoutParams(-2, -2));
        body.addView(header);

        // Yeni kayıt
        final long newRecordGarden = filter > 0 ? filter : homeActiveGardenIdOrZero();
        TextView create = text("+  Yeni elek kaydı", 16, BG, true);
        create.setGravity(Gravity.CENTER);
        create.setMinHeight(dp(48));
        create.setBackground(round(GREEN, 24, Color.TRANSPARENT));
        create.setContentDescription("Yeni elek kaydı oluştur");
        create.setOnClickListener(v -> startActivity(
                new Intent(this, ElekActivity.class).putExtra("garden_id", newRecordGarden)));
        body.addView(create, gardensBlockParams(14));

        // Tezgâh ve Yağhane: yan yana iki küçük kart (eskiden iki tam genişlik düğme; çok yer kaplıyordu).
        LinearLayout tools = row();
        tools.setGravity(Gravity.CENTER_VERTICAL);
        // Tezgah Modu (tüccar): kantarda kasa kasa zeytin alımı, alım fişi WhatsApp'tan.
        View tezgah = elekToolTile(R.drawable.ic_op_basket, "Tezgâh", "kasa kasa alım",
                "Tüccar Tezgahı'nı aç: kasa kasa zeytin alımı");
        tezgah.setOnClickListener(v -> startActivity(new Intent(this, TezgahActivity.class)));
        tools.addView(tezgah, new LinearLayout.LayoutParams(0, -2, 1));
        // Yağhane: sıkım defteri ("kaç kilodan aldım", yağhaneleri karşılaştır).
        View oil = elekToolTile(R.drawable.ic_op_drop, "Yağhane", "kaç kilodan?",
                "Yağhane sıkım defterini aç: hangi yağhane kaç kilodan yağ verdi");
        oil.setOnClickListener(v -> startActivity(new Intent(this, OilActivity.class)));
        LinearLayout.LayoutParams op = new LinearLayout.LayoutParams(0, -2, 1);
        op.setMargins(dp(10), 0, 0, 0);
        tools.addView(oil, op);
        body.addView(tools, gardensBlockParams(10));

        // Bahçe filtresi
        if (gardenIds.size() > 1) {
            HorizontalScrollView scroller = new HorizontalScrollView(this);
            scroller.setHorizontalScrollBarEnabled(false);
            LinearLayout chips = row();
            for (int i = -1; i < gardenIds.size(); i++) {
                final long id = i < 0 ? -1 : gardenIds.get(i)[0];
                String label = i < 0 ? "Tüm bahçeler" : gardenNames.get(i);
                boolean on = id == filter;
                TextView chip = text(label, 12, on ? GREEN : MUTED, true);
                chip.setGravity(Gravity.CENTER);
                chip.setMinHeight(dp(40));
                chip.setPadding(dp(14), 0, dp(14), 0);
                chip.setBackground(round(on ? GREEN_SOFT : Color.TRANSPARENT, 20, on ? GREEN : BORDER));
                chip.setContentDescription("Filtre: " + label + (on ? ", seçili" : ""));
                final long current = filter;
                chip.setOnClickListener(v -> {
                    if (id == current) return;
                    db.setSetting(ELEK_FILTER_SETTING, String.valueOf(id));
                    refreshGardensKeepingScroll();
                });
                LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-2, -2);
                if (i > -1) cp.setMargins(dp(8), 0, 0, 0);
                chips.addView(chip, cp);
            }
            scroller.addView(chips);
            body.addView(scroller, gardensBlockParams(16));
        }

        if (rows.isEmpty()) {
            body.addView(emptyCard(
                    filter > 0 ? "Bu bahçede henüz elek kaydı yok" : "Bu sezon henüz elek kaydı yok",
                    "İlk elek kaydını eklediğinde sezon toplamı ve sınıf dağılımı burada görünür."),
                    gardensBlockParams(12));
            return scroll;
        }

        // Sezon toplamı
        int gold = GreenTheme.color(R.color.zd_warning);
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(16), dp(14), dp(16), dp(16));
        card.setBackground(round(CARD, 20, BORDER));
        LinearLayout top = row();
        top.setGravity(Gravity.BOTTOM);
        LinearLayout left = new LinearLayout(this);
        left.setOrientation(LinearLayout.VERTICAL);
        TextView label = text("SEZON TOPLAMI", 11, MUTED, true);
        label.setLetterSpacing(0.08f);
        left.addView(label);
        TextView revenue = text(fmtTl(totalRevenue), 28, gold, true);
        revenue.setPadding(0, dp(2), 0, 0);
        left.addView(revenue);
        top.addView(left, new LinearLayout.LayoutParams(0, -2, 1));
        LinearLayout right = new LinearLayout(this);
        right.setOrientation(LinearLayout.VERTICAL);
        right.setGravity(Gravity.RIGHT);
        right.addView(text(fmtKg(totalKg), 15, TEXT, true));
        TextView avg = text("ort. " + ElekInsights.formatPerKg(totalRevenue, totalKg), 12, MUTED, false);
        avg.setPadding(0, dp(2), 0, 0);
        right.addView(avg);
        top.addView(right, new LinearLayout.LayoutParams(-2, -2));
        card.addView(top);

        LinearLayout.LayoutParams barParams = new LinearLayout.LayoutParams(-1, dp(10));
        barParams.setMargins(0, dp(12), 0, 0);
        card.addView(elekDistributionBar(seasonGrades, 5), barParams);
        // Numara numara kilo: Double / 1 / 2 üstte, 3 / 4 / Yağlık altta (kilo + yüzde).
        LinearLayout.LayoutParams gradesParams = new LinearLayout.LayoutParams(-1, -2);
        gradesParams.setMargins(0, dp(10), 0, 0);
        card.addView(elekGradeKgGrid(seasonGrades), gradesParams);

        LinearLayout stats = row();
        stats.setGravity(Gravity.TOP);
        stats.addView(gardenStat("Kayıt", String.valueOf(rows.size()), TEXT), new LinearLayout.LayoutParams(0, -2, 1));
        LinearLayout.LayoutParams second = new LinearLayout.LayoutParams(0, -2, 1);
        second.setMargins(dp(8), 0, 0, 0);
        stats.addView(gardenStat("En çok çıkan", ElekInsights.topGrade(seasonGrades), TEXT), second);
        LinearLayout.LayoutParams third = new LinearLayout.LayoutParams(0, -2, 1);
        third.setMargins(dp(8), 0, 0, 0);
        stats.addView(gardenStat("Son kayıt", ElekInsights.formatDate(rows.get(0).date, true), TEXT), third);
        LinearLayout.LayoutParams statsParams = new LinearLayout.LayoutParams(-1, -2);
        statsParams.setMargins(0, dp(12), 0, 0);
        card.addView(stats, statsParams);
        card.setContentDescription("Sezon toplamı " + fmtTl(totalRevenue) + ", " + fmtKg(totalKg)
                + ", ortalama " + ElekInsights.formatPerKg(totalRevenue, totalKg) + ". "
                + elekGradeKgSpeech(seasonGrades) + " " + rows.size() + " kayıt.");
        body.addView(card, gardensBlockParams(12));

        // Alacaklarım: açık alacak varsa tek kart (dokununca Alıcılarım).
        String payToday = SalePayStatus.ymd(java.util.Calendar.getInstance());
        View receivables = receivablesCard(payToday);
        if (receivables != null) body.addView(receivables, gardensBlockParams(12));

        // Son kayıtlar
        LinearLayout listHeader = row();
        TextView listTitle = text("Son kayıtlar", 18, TEXT, true);
        listHeader.addView(listTitle, new LinearLayout.LayoutParams(0, -2, 1));
        TextView all = text("Tümünü gör  ›", 13, GREEN, true);
        all.setGravity(Gravity.CENTER_VERTICAL);
        all.setMinHeight(dp(44));
        all.setContentDescription("Tüm elek kayıtlarını aç");
        all.setOnClickListener(v -> startActivity(new Intent(this, ElekArchiveActivity.class)
                .putExtra(ElekArchiveActivity.EXTRA_GARDEN_ID, archiveFilter)));
        listHeader.addView(all, new LinearLayout.LayoutParams(-2, -2));
        body.addView(listHeader, gardensBlockParams(16));

        int shown = Math.min(5, rows.size());
        for (int i = 0; i < shown; i++) {
            body.addView(elekRecordRow(rows.get(i), payToday), gardensBlockParams(i == 0 ? 4 : 10));
        }
        return scroll;
    }

    private long homeActiveGardenIdOrZero() {
        try {
            return Long.parseLong(db.getSetting(homeActiveGardenSettingKey(), "0"));
        } catch (Exception ignored) {
            return 0;
        }
    }

    /** Elek ekranında küçük araç kartı: yeşil ikon + başlık + tek satır açıklama (Tezgâh, Yağhane). */
    private View elekToolTile(int icon, String title, String sub, String description) {
        LinearLayout tile = row();
        tile.setGravity(Gravity.CENTER_VERTICAL);
        tile.setMinimumHeight(dp(56));
        tile.setPadding(dp(12), dp(8), dp(10), dp(8));
        tile.setBackground(round(CARD, 16, BORDER));
        tile.setContentDescription(description);
        tile.setClickable(true);
        tile.setFocusable(true);
        android.util.TypedValue ripple = new android.util.TypedValue();
        if (getTheme().resolveAttribute(android.R.attr.selectableItemBackground, ripple, true)) {
            tile.setForeground(getDrawable(ripple.resourceId));
        }
        android.widget.ImageView ic = new android.widget.ImageView(this);
        ic.setImageResource(icon);
        ic.setColorFilter(GREEN);
        ic.setPadding(dp(7), dp(7), dp(7), dp(7));
        ic.setBackground(round(GREEN_SOFT, 12, Color.TRANSPARENT));
        ic.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        tile.addView(ic, new LinearLayout.LayoutParams(dp(36), dp(36)));
        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        words.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        TextView t = text(title, 15, TEXT, true);
        t.setSingleLine(true);
        words.addView(t);
        TextView st = text(sub, 12, MUTED, false);
        st.setSingleLine(true);
        st.setEllipsize(TextUtils.TruncateAt.END);
        words.addView(st);
        LinearLayout.LayoutParams wp = new LinearLayout.LayoutParams(0, -2, 1);
        wp.setMargins(dp(10), 0, 0, 0);
        tile.addView(words, wp);
        return tile;
    }

    /** Sezon kartında her numaranın kilosu ve payı: 3 sütun × 2 satır, renk noktası çubuktaki renkle aynı. */
    private View elekGradeKgGrid(double[] kg) {
        int[] colors = elekGradeColors();
        int[] share = ElekInsights.shares(kg);
        String[] names = {"Double", "1 Numara", "2 Numara", "3 Numara", "4 Numara", "Yağlık"};
        LinearLayout grid = new LinearLayout(this);
        grid.setOrientation(LinearLayout.VERTICAL);
        grid.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        for (int r = 0; r < 2; r++) {
            LinearLayout line = row();
            line.setGravity(Gravity.TOP);
            for (int c = 0; c < 3; c++) {
                int i = r * 3 + c;
                boolean has = i < kg.length && kg[i] > 0;
                LinearLayout cell = new LinearLayout(this);
                cell.setOrientation(LinearLayout.VERTICAL);
                cell.setPadding(dp(10), dp(8), dp(8), dp(8));
                cell.setBackground(round(GreenTheme.color(R.color.zd_surface), 12, Color.TRANSPARENT));
                LinearLayout head = row();
                head.setGravity(Gravity.CENTER_VERTICAL);
                View dot = new View(this);
                dot.setBackground(round(has ? colors[i] : BORDER, 4, Color.TRANSPARENT));
                head.addView(dot, new LinearLayout.LayoutParams(dp(8), dp(8)));
                TextView name = text(names[i], 11, MUTED, true);
                name.setSingleLine(true);
                LinearLayout.LayoutParams np = new LinearLayout.LayoutParams(-2, -2);
                np.setMargins(dp(6), 0, 0, 0);
                head.addView(name, np);
                cell.addView(head);
                String kgText = has ? fmtKg(kg[i]) : "—";
                // Dar hücre: "12.345,5 kg" gibi uzun değerler küçülür, kesilmez.
                TextView amount = text(kgText, kgText.length() > 10 ? 13 : kgText.length() > 8 ? 14 : 16, has ? TEXT : MUTED, true);
                amount.setSingleLine(true);
                amount.setPadding(0, dp(4), 0, 0);
                cell.addView(amount);
                cell.addView(text(has ? "%" + share[i] : " ", 11, MUTED, false));
                LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(0, -2, 1);
                if (c > 0) cp.setMargins(dp(6), 0, 0, 0);
                line.addView(cell, cp);
            }
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
            if (r > 0) lp.setMargins(0, dp(6), 0, 0);
            grid.addView(line, lp);
        }
        return grid;
    }

    /** Ekran okuyucu: "Double 12 kilo yüzde 1, 1 Numara 85 kilo yüzde 9, …" */
    private String elekGradeKgSpeech(double[] kg) {
        int[] share = ElekInsights.shares(kg);
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < kg.length && i < ElekInsights.GRADE_NAMES.length; i++) {
            if (kg[i] <= 0) continue;
            out.append(out.length() == 0 ? "Numaralar: " : ", ");
            out.append(ElekInsights.GRADE_NAMES[i]).append(' ').append(fmtKg(kg[i]).replace("kg", "kilo"))
                    .append(" yüzde ").append(share[i]);
        }
        return out.length() == 0 ? "Henüz miktar girilmedi." : out.append('.').toString();
    }

    private View elekDistributionBar(double[] grades, int radiusDp) {
        LinearLayout bar = row();
        bar.setBackground(round(GreenTheme.color(R.color.zd_surface), radiusDp, Color.TRANSPARENT));
        bar.setClipToOutline(true);
        bar.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        int[] colors = elekGradeColors();
        boolean first = true;
        for (int i = 0; i < grades.length && i < colors.length; i++) {
            if (grades[i] <= 0) continue;
            View segment = new View(this);
            segment.setBackgroundColor(colors[i]);
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, -1, (float) grades[i]);
            if (!first) p.setMargins(dp(2), 0, 0, 0);
            first = false;
            bar.addView(segment, p);
        }
        return bar;
    }

    /** Açık alacak özeti; alacak yoksa null (kart gösterilmez). */
    private View receivablesCard(String today) {
        SalePayments.Outstanding o;
        try {
            String owner = db.getActiveOwnerUid();
            o = SalePayments.outstanding(db.getReadableDatabase(), owner == null ? "" : owner, today);
        } catch (RuntimeException e) {
            return null;
        }
        if (o.count == 0) return null;
        int gold = GreenTheme.color(R.color.zd_warning);
        int danger = GreenTheme.color(R.color.zd_danger);
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(16), dp(14), dp(16), dp(14));
        card.setBackground(round(CARD, 20, BORDER));
        LinearLayout head = row();
        TextView label = text("ALACAKLARIM", 11, MUTED, true);
        label.setLetterSpacing(0.08f);
        head.addView(label, new LinearLayout.LayoutParams(0, -2, 1));
        head.addView(text("Alıcılara göre  ›", 12, GREEN, true));
        card.addView(head);
        LinearLayout amountRow = row();
        amountRow.setGravity(Gravity.BOTTOM);
        TextView total = text(fmtTl(o.total), 24, gold, true);
        amountRow.addView(total, new LinearLayout.LayoutParams(0, -2, 1));
        amountRow.addView(text("bekleyen", 12, MUTED, false));
        LinearLayout.LayoutParams ap = new LinearLayout.LayoutParams(-1, -2);
        ap.topMargin = dp(4);
        card.addView(amountRow, ap);
        LinearLayout chips = row();
        chips.addView(payPill(o.count + " satış · " + o.buyers + " alıcı", MUTED, GreenTheme.color(R.color.zd_surface)));
        if (o.overdueCount > 0) {
            TextView late = payPill("! " + o.overdueCount + " gecikmiş · " + fmtTl(o.overdueTotal), danger, 0x33FF6B63);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
            lp.leftMargin = dp(8);
            chips.addView(late, lp);
        }
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-1, -2);
        cp.topMargin = dp(10);
        card.addView(chips, cp);
        card.setContentDescription("Alacaklarım: " + fmtTl(o.total) + " bekleyen, " + o.count + " satış, " + o.buyers
                + " alıcı" + (o.overdueCount > 0 ? ", " + o.overdueCount + " gecikmiş " + fmtTl(o.overdueTotal) : "")
                + ". Alıcılarım'ı açmak için dokun.");
        card.setOnClickListener(v -> startActivity(new Intent(this, BuyersActivity.class)));
        return card;
    }

    private TextView payPill(String value, int color, int fill) {
        TextView t = text(value, 11, color, true);
        t.setGravity(Gravity.CENTER);
        t.setSingleLine(true);
        t.setPadding(dp(10), dp(4), dp(10), dp(4));
        t.setBackground(round(fill, 12, Color.TRANSPARENT));
        return t;
    }

    /** Kaydın satış/tahsilat satırı: solda alıcı, sağda durum etiketi (dokununca "Ödeme aldım"). */
    private View elekPayRow(ElekRow r, String today) {
        String owner = db.getActiveOwnerUid();
        if (owner == null) owner = "";
        SalePayments.Info info = null;
        try {
            long saleId = new ElekSaleBridge(db).linkedSaleId(r.id);
            if (saleId > 0) info = SalePayments.sale(db.getReadableDatabase(), owner, saleId);
        } catch (RuntimeException ignored) { }
        int kind = info == null ? SalePayStatus.NO_SALE : info.kind(today);
        String label = info == null ? SalePayStatus.label(kind, 0, 0, "", today) : info.label(today);
        int color, fill;
        switch (kind) {
            case SalePayStatus.PAID: color = GREEN; fill = GREEN_SOFT; label = "✓ " + label; break;
            case SalePayStatus.OVERDUE: color = GreenTheme.color(R.color.zd_danger); fill = 0x33FF6B63; break;
            case SalePayStatus.NO_SALE: color = MUTED; fill = GreenTheme.color(R.color.zd_surface); break;
            default: color = GreenTheme.color(R.color.zd_warning); fill = GreenTheme.color(R.color.zd_warning_soft);
        }
        LinearLayout line = row();
        String who = info == null ? "" : info.buyer;
        TextView buyer = text(who.isEmpty() ? (info == null ? "" : "Alıcı belirtilmedi") : who, 12,
                who.isEmpty() ? MUTED : TEXT, !who.isEmpty());
        buyer.setSingleLine(true);
        buyer.setEllipsize(TextUtils.TruncateAt.END);
        line.addView(buyer, new LinearLayout.LayoutParams(0, -2, 1));
        TextView pill = payPill(label, color, fill);
        pill.setMinHeight(dp(32));
        if (info != null) {
            final long saleId = info.saleId;
            final String spoken = SalePayStatus.spoken(kind, info.net, info.received, info.due, today);
            pill.setContentDescription(spoken + ". Ödeme aldım penceresini açmak için dokun.");
            pill.setOnClickListener(v -> PaymentSheet.show(this, db, saleId, this::refreshGardensKeepingScroll));
        } else {
            pill.setContentDescription("Satış işaretlenmedi");
        }
        line.addView(pill, new LinearLayout.LayoutParams(-2, -2));
        return line;
    }

    private View elekRecordRow(ElekRow r, String today) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(14), dp(12), dp(14), dp(14));
        card.setBackground(round(CARD, 18, BORDER));
        card.setClickable(true);
        card.setFocusable(true);
        LinearLayout top = row();
        top.setGravity(Gravity.TOP);
        LinearLayout left = new LinearLayout(this);
        left.setOrientation(LinearLayout.VERTICAL);
        left.addView(text(ElekInsights.formatDate(r.date, false), 15, TEXT, true));
        TextView meta = text(r.garden + "  ·  " + (r.mixedKg > 0 && r.mixedKg >= r.kg - 0.0001
                ? ElekMixedEntry.LABEL + " " : "") + fmtKg(r.kg), 12, MUTED, false);
        meta.setSingleLine(true);
        meta.setEllipsize(TextUtils.TruncateAt.END);
        meta.setPadding(0, dp(2), 0, 0);
        left.addView(meta);
        top.addView(left, new LinearLayout.LayoutParams(0, -2, 1));
        LinearLayout right = new LinearLayout(this);
        right.setOrientation(LinearLayout.VERTICAL);
        right.setGravity(Gravity.RIGHT);
        right.addView(text(fmtTl(r.revenue), 15, TEXT, true));
        TextView perKg = text(ElekInsights.formatPerKg(r.revenue, r.kg), 12, MUTED, false);
        perKg.setPadding(0, dp(2), 0, 0);
        right.addView(perKg);
        top.addView(right, new LinearLayout.LayoutParams(-2, -2));
        card.addView(top);
        LinearLayout.LayoutParams payParams = new LinearLayout.LayoutParams(-1, -2);
        payParams.setMargins(0, dp(8), 0, 0);
        card.addView(elekPayRow(r, today), payParams);
        LinearLayout.LayoutParams barParams = new LinearLayout.LayoutParams(-1, dp(6));
        barParams.setMargins(0, dp(10), 0, 0);
        card.addView(elekDistributionBar(r.grades, 3), barParams);
        card.setContentDescription(ElekInsights.formatDate(r.date, false) + ", " + r.garden + ", "
                + fmtKg(r.kg) + ", " + fmtTl(r.revenue) + ", ortalama " + ElekInsights.formatPerKg(r.revenue, r.kg)
                + ". " + (r.mixedKg > 0 ? "Sınıfsız toplam kayıt." : ElekInsights.accessibleLegend(r.grades))
                + " Makbuzu açmak için dokun.");
        card.setOnClickListener(v -> startActivity(new Intent(this, ElekReceiptActivity.class)
                .putExtra(ElekReceiptActivity.EXTRA_RECORD_ID, r.id)));
        return card;
    }




    // =========================================================
    // PİYASA
    // =========================================================

    private View buildMarketSection() {
        ScrollView scroll = scroll();

        LinearLayout body =
                pageBody();

        scroll.addView(body);

        body.addView(
                sectionTitleWithAction(
                        "Zeytin Piyasası",
                        "İzin verilmiş gerçek satış kayıtlarından oluşan bölgesel piyasa",
                        "+ Satış Ekle",
                        v ->
                                startActivity(
                                        new Intent(
                                                this,
                                                SaleActivity.class
                                        )
                                )
                )
        );

        String[] grades = {
                "Double",
                "1",
                "2",
                "3",
                "4",
                "Yağlık"
        };

        for (String grade : grades) {
            body.addView(
                    marketGradeCard(
                            grade
                    )
            );
        }

        LinearLayout filterInfo =
                verticalCard();

        filterInfo.setPadding(
                dp(16),
                dp(14),
                dp(16),
                dp(14)
        );

        filterInfo.addView(
                text(
                        "🔎  Piyasa görünümü",
                        16,
                        TEXT,
                        true
                )
        );

        TextView filterSub =
                text(
                        "Elekler aynı ekranda gösterilir. Bölgesel karşılaştırma için Meydan’daki piyasa bandını kullanabilirsin.",
                        13,
                        MUTED,
                        false
                );

        filterSub.setPadding(
                0,
                dp(5),
                0,
                0
        );

        filterInfo.addView(
                filterSub
        );

        TextView detail =
                button(
                        "Ayrıntılı piyasa ve filtreler",
                        v ->
                                startActivity(
                                        new Intent(
                                                this,
                                                MarketActivity.class
                                        )
                                )
                );

        LinearLayout.LayoutParams detailParams =
                new LinearLayout.LayoutParams(
                        -1,
                        dp(48)
                );

        detailParams.setMargins(
                0,
                dp(12),
                0,
                0
        );

        filterInfo.addView(
                detail,
                detailParams
        );

        LinearLayout.LayoutParams fp =
                new LinearLayout.LayoutParams(
                        -1,
                        -2
                );

        fp.setMargins(
                0,
                dp(2),
                0,
                dp(18)
        );

        body.addView(
                filterInfo,
                fp
        );

        return scroll;
    }

    private View marketGradeCard(
            String grade
    ) {
        Cursor c = null;

        List<Double> prices =
                new ArrayList<>();

        double kg = 0;
        int count = 0;

        try {
            c =
                    marketRepository
                            .getMarketSalesByGrade(
                                    grade
                            );

            while (
                    c != null
                            && c.moveToNext()
            ) {
                double p =
                        getDouble(
                                c,
                                "price_per_kg"
                        );

                double k =
                        getDouble(
                                c,
                                "kg"
                        );

                if (p > 0) {
                    prices.add(p);
                }

                if (k > 0) {
                    kg += k;
                }

                count++;
            }

        } finally {
            if (c != null) {
                c.close();
            }
        }

        Collections.sort(
                prices
        );

        double median =
                median(prices);

        double min =
                prices.isEmpty()
                        ? 0
                        : prices.get(0);

        double max =
                prices.isEmpty()
                        ? 0
                        : prices.get(
                        prices.size() - 1
                );

        LinearLayout card =
                verticalCard();

        card.setPadding(
                dp(18),
                dp(16),
                dp(18),
                dp(16)
        );

        card.addView(
                text(
                        grade
                                + " No Piyasası"
                                .replace(
                                        "Double No",
                                        "Double"
                                )
                                .replace(
                                        "Yağlık No",
                                        "Yağlık"
                                ),
                        20,
                        GREEN_DARK,
                        true
                )
        );

        LinearLayout line = row();

        LinearLayout a =
                new LinearLayout(this);

        a.setOrientation(
                LinearLayout.VERTICAL
        );

        a.addView(
                text(
                        "Medyan Fiyat",
                        13,
                        MUTED,
                        false
                )
        );

        a.addView(
                text(
                        median > 0
                                ? fmtPrice(median)
                                : "—",
                        25,
                        GREEN_DARK,
                        true
                )
        );

        line.addView(
                a,
                new LinearLayout.LayoutParams(
                        0,
                        -2,
                        1
                )
        );

        LinearLayout b =
                new LinearLayout(this);

        b.setOrientation(
                LinearLayout.VERTICAL
        );

        b.addView(
                text(
                        "Fiyat Aralığı",
                        13,
                        MUTED,
                        false
                )
        );

        b.addView(
                text(
                        min > 0
                                ? fmtPrice(min)
                                + " – "
                                + fmtPrice(max)
                                : "—",
                        18,
                        TEXT,
                        true
                )
        );

        line.addView(
                b,
                new LinearLayout.LayoutParams(
                        0,
                        -2,
                        1
                )
        );

        LinearLayout.LayoutParams lp =
                new LinearLayout.LayoutParams(
                        -1,
                        -2
                );

        lp.setMargins(
                0,
                dp(12),
                0,
                0
        );

        card.addView(
                line,
                lp
        );

        card.addView(
                padded(
                        text(
                                "Satış hacmi: "
                                        + fmtKg(kg)
                                        + "   •   Gerçek satış: "
                                        + count
                                        + " kayıt",
                                13,
                                MUTED,
                                false
                        ),
                        12
                )
        );

        LinearLayout.LayoutParams cp =
                new LinearLayout.LayoutParams(
                        -1,
                        -2
                );

        cp.setMargins(
                0,
                0,
                0,
                dp(12)
        );

        card.setLayoutParams(cp);

        return card;
    }

    // =========================================================
    // RAPORLAR
    // =========================================================

    private View buildReportsSection() {
        final int activeYear = db.getActiveSeasonYear();
        final String activeUid = db.getActiveOwnerUid() == null ? "" : db.getActiveOwnerUid();

        if (reportsSectionCache != null
                && reportsSectionCacheYear == activeYear
                && activeUid.equals(reportsSectionCacheUid)) {
            return reportsSectionCache;
        }

        ZeytinLeagueContainerView container =
                new ZeytinLeagueContainerView(
                        this,
                        activeYear,
                        activeUid,
                        this::showSeasonPicker,
                        this::openSeasonReport
                );

        String marketInitialRegion =
                db.getSetting(
                        "user_district",
                        ""
                );

        String marketInitialProvince =
                db.getSetting(
                        "user_province",
                        ""
                );

        HomeGardenSnapshot marketGarden =
                loadHomeGardenSnapshot();

        if (marketGarden != null) {
            if (TextUtils.isEmpty(marketInitialRegion)) {
                if (!TextUtils.isEmpty(marketGarden.district)) {
                    marketInitialRegion = marketGarden.district;
                } else if (!TextUtils.isEmpty(marketGarden.province)) {
                    marketInitialRegion = marketGarden.province;
                }
            }

            if (TextUtils.isEmpty(marketInitialProvince)
                    && !TextUtils.isEmpty(marketGarden.province)) {
                marketInitialProvince = marketGarden.province;
            }
        }

        container.configureMarket(
                marketRepository,
                db,
                marketInitialRegion,
                marketInitialProvince
        );

        reportsSectionCache = container;
        reportsSectionCacheYear = activeYear;
        reportsSectionCacheUid = activeUid;

        return container;
    }

    // =========================================================
    // SEZON RAPORUM (Zeytin Ligi → "Kişisel raporlar ve işlem geçmişi")
    // Görünüm SeasonReportView'da, kurallar SeasonReportModel'de; burada yalnızca
    // mevcut sezon/sahip filtreli DatabaseHelper toplamları okunur.
    // =========================================================
    private boolean seasonReportOpen;
    private Object seasonReportBack;

    /**
     * Sezon Raporum açıkken geri tuşu uygulamadan çıkmasın, Zeytin Ligi'ne dönsün.
     * Android 13+ için geri dinleyicisi yalnızca rapor açıkken kayıtlıdır (BackCompat);
     * Android 12 ve altında onBackPressed aynı işi yapar.
     */
    /** Tanıtım modunda ana sayfanın üstündeki ince şerit: örnek veriler olduğunu söyler, dokununca kapatır. */
    private View tanitimBanner() {
        TextView t = text("Tanıtım modu · örnek verilerle  ·  Kapat ›", 13, GreenTheme.color(R.color.zd_text), true);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(12), dp(8), dp(12), dp(8));
        t.setBackground(round(GreenTheme.color(R.color.zd_green_soft), 14, GreenTheme.color(R.color.zd_green_mid_dim)));
        t.setOnClickListener(v -> askTanitimOff());
        return t;
    }

    void askTanitimOff() {
        new android.app.AlertDialog.Builder(this)
                .setTitle("Tanıtım modu kapatılsın mı?")
                .setMessage("Örnek veriler silinir, kendi kayıtların geri gelir.")
                .setPositiveButton("Kapat", (d, w) -> {
                    TanitimModu.setActive(this, false);
                    android.widget.Toast.makeText(this, "Tanıtım modu kapandı.", android.widget.Toast.LENGTH_SHORT).show();
                    recreate();
                })
                .setNegativeButton("Vazgeç", null)
                .show();
    }

    void askTanitimOn() {
        new android.app.AlertDialog.Builder(this)
                .setTitle("Tanıtım modu açılsın mı?")
                .setMessage("Reklam ya da gösterim için örnek verilerle çalışır. Kendi kayıtların görünmez ve değişmez; "
                        + "örnek veriler buluta, piyasaya ve yedeğe gitmez. Kapatınca örnek veriler silinir.\n\n"
                        + "Tanıtım modundayken gerçek kayıt yapma; kapatınca silinir.")
                .setPositiveButton("Aç", (d, w) -> {
                    TanitimModu.setActive(this, true);
                    android.widget.Toast.makeText(this, "Tanıtım modu açık: örnek veriler yüklendi.", android.widget.Toast.LENGTH_LONG).show();
                    recreate();
                })
                .setNegativeButton("Vazgeç", null)
                .show();
    }

    /** Tanecik'in bildikleri: ana sayfadaki hava, son hasat, alacaklar, elek raporunun en iyi alıcısı. */
    private TanecikLines.Facts tanecikFacts() {
        TanecikLines.Facts f = new TanecikLines.Facts();
        HomeWeatherState w = homeWeather;
        if (w != null) {
            WeatherRepository.WeatherSnapshot c = w.current != null ? w.current : (w.forecast != null ? w.forecast.current : null);
            if (c != null) {
                f.tempC = c.temperatureC;
                f.windKmh = c.windKmh;
                f.raining = TanecikLines.rainCode(c.weatherCode);
            }
            if (w.forecast != null) {
                double max = Double.NaN;
                int n = 0;
                for (WeatherRepository.HourlyForecast hf : w.forecast.hourly) {
                    if (n++ >= 24) break;
                    if (!Double.isNaN(hf.precipitationProbability))
                        max = Double.isNaN(max) ? hf.precipitationProbability : Math.max(max, hf.precipitationProbability);
                }
                f.rainChance = max;
            }
        }
        f.hasGarden = tanecikHasGarden;
        f.daysSinceHarvest = tanecikLastHarvest;
        if (w != null && w.forecast != null) {
            String tomorrow = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
                    .format(new java.util.Date(System.currentTimeMillis() + 86400000L));
            for (WeatherRepository.DailyForecast d : w.forecast.daily) {
                if (tomorrow.equals(d.dateIso)) { f.tomorrowRain = d.precipitationProbability; break; }
            }
        }
        if (db == null) return f;
        try {
            String owner = db.getActiveOwnerUid();
            int season = db.getActiveSeasonYear();
            android.database.sqlite.SQLiteDatabase rdb = db.getReadableDatabase();
            List<BuyerDirectory.Summary> buyers = BuyerDirectory.list(rdb, owner, season);
            List<BuyerElekReport.Buyer> active = new ArrayList<>();
            for (BuyerDirectory.Summary b : buyers) {
                if (b.saleCount > 0) active.add(new BuyerElekReport.Buyer(b.id, b.name, b.receivable));
            }
            // Elek kartıyla aynı toplam (alıcısız elek kayıtları ve elle girilen satışlar dahil).
            SeasonSales.Totals sales = SeasonSales.season(new ElekRepository(db), rdb, owner, season);
            f.seasonKg = sales.kg;
            f.seasonTl = sales.tl;
            // Alacaklarım kartıyla aynı toplam ve alıcı sayısı.
            String todayIso = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
            SalePayments.Outstanding open = SalePayments.outstanding(rdb, owner == null ? "" : owner, todayIso);
            f.receivableTotal = open.total;
            f.receivableCount = open.count > 0 ? Math.max(1, open.buyers) : 0;
            tanecikSalesFacts(rdb, owner, season, f);
            if (active.size() >= 2) {
                BuyerElekReport.Report r = BuyerElekReport.build(BuyerDirectory.fairSales(rdb, owner, season), active);
                if (!r.sections.isEmpty() && r.sections.get(0).compared && r.sections.get(0).tone > 0) {
                    BuyerElekReport.Section best = r.sections.get(0);
                    int colon = best.title.indexOf(':');
                    f.bestBuyer = colon > 0 ? best.title.substring(0, colon) : "";
                    f.bestBuyerPerKg = best.perKg;
                }
            }
        } catch (RuntimeException ignored) {
            // Veri okunamazsa Tanecik genel sözlerle devam eder.
        }
        return f;
    }

    /** Ana sayfanın kayan sayfası (Tanecik'in kartları ve itmesi için); ana sayfa açık değilse null. */
    private ScrollView homeScroll() {
        if (!"HOME".equals(currentSection) || contentHost == null || contentHost.getChildCount() == 0) return null;
        View v = contentHost.getChildAt(0);
        return v instanceof ScrollView ? (ScrollView) v : null;
    }

    /** Kullanıcı ekrana dokundu: Tanecik sayfayı itiyorsa hemen bıraksın. */
    @Override
    public boolean dispatchTouchEvent(android.view.MotionEvent ev) {
        if (tanecik != null && ev.getActionMasked() == android.view.MotionEvent.ACTION_DOWN) tanecik.userTouched();
        return super.dispatchTouchEvent(ev);
    }

    /** Bugünkü satış ve en eski bekleyen alacak (Tanecik için). */
    private static void tanecikSalesFacts(android.database.sqlite.SQLiteDatabase rdb, String owner, int season,
                                          TanecikLines.Facts f) {
        String today = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
        String own = owner == null ? "" : owner;
        android.database.Cursor c = rdb.rawQuery("SELECT COALESCE(SUM(s.total_kg),0), COALESCE(SUM(s.gross_total),0) FROM sales s "
                + "WHERE COALESCE(s.owner_uid,'')=? AND s.season_year=? AND COALESCE(s.sale_kind,'SALE')='SALE' AND "
                + BuyerDirectory.ISO_DATE + "=?", new String[]{own, String.valueOf(season), today});
        try { if (c.moveToFirst()) { f.todayKg = c.getDouble(0); f.todayTl = c.getDouble(1); } } finally { c.close(); }
        // Satış tarihinden bu yana en uzun bekleyen açık alacak.
        c = rdb.rawQuery("SELECT MIN(" + BuyerDirectory.ISO_DATE + "), COALESCE(b.name,'') FROM receivables r "
                + "INNER JOIN sales s ON s.id=r.related_sale_id LEFT JOIN buyers b ON b.id=s.buyer_id "
                + "WHERE COALESCE(r.owner_uid,'')=? AND COALESCE(r.status,'OPEN')<>'CLOSED' "
                + "AND r.amount - r.total_received > 0.009 AND COALESCE(b.name,'')<>''", new String[]{own});
        try {
            if (c.moveToFirst() && !c.isNull(0)) {
                int day = BuyerFairCompare.epochDay(c.getString(0));
                int now = BuyerFairCompare.epochDay(today);
                if (day != Integer.MIN_VALUE && now != Integer.MIN_VALUE && now >= day) {
                    f.oldestReceivableDays = now - day;
                    f.oldestReceivableBuyer = c.getString(1);
                }
            }
        } finally { c.close(); }
    }

    /** Tanecik'in balonundaki düğme. */
    private void tanecikAction(String action) {
        if ("TOUR".equals(action)) {
            startTanecikTour();
        } else if (action != null && action.startsWith("ASK|")) {
            // Tanecik'in önerdiği soru asistana yazılı gider; cevap asistanın kendi kurallarıyla, kayıtlardan gelir.
            String q = action.substring(4).trim();
            if (!q.isEmpty()) askZeytinAssistant(q);
        } else if (TanecikLines.GO_ELEK.equals(action)) {
            showSection("ELEK");
        } else if (TanecikLines.GO_WEATHER.equals(action)) {
            HomeWeatherState w = homeWeather;
            if (w != null && w.today != null && w.today.openWeather != null) w.today.openWeather.run();
        } else if (TanecikLines.GO_BUYERS.equals(action)) {
            BuyersActivity.open(this, 0);
        } else if (TanecikLines.GO_REPORT.equals(action)) {
            startActivity(new Intent(this, BuyersActivity.class).putExtra(BuyersActivity.EXTRA_REPORT, true));
        }
    }

    private void updateTanecik() {
        if (tanecik == null) return;
        boolean onPage = "HOME".equals(currentSection) || (tanecik.touring()
                && ("ELEK".equals(currentSection) || "GARDENS".equals(currentSection)
                || "REPORTS".equals(currentSection) || "MEYDAN".equals(currentSection)));
        tanecik.setActive(screenResumed && onPage && !seasonReportOpen);
    }

    /** Açık bölümde aşağı kaydırılabilen en büyük alan (Tanecik'in elle kaydırması için). */
    private View tourScroller() {
        if (contentHost == null) return null;
        View best = null;
        java.util.ArrayDeque<View> queue = new java.util.ArrayDeque<>();
        queue.add(contentHost);
        int seen = 0;
        while (!queue.isEmpty() && seen < 400) {
            View v = queue.poll();
            seen++;
            if (!v.isShown()) continue;
            if (v != contentHost && v.canScrollVertically(1)
                    && (best == null || v.getHeight() > best.getHeight())) best = v;
            if (v instanceof android.view.ViewGroup) {
                android.view.ViewGroup g = (android.view.ViewGroup) v;
                for (int i = 0; i < g.getChildCount(); i++) queue.add(g.getChildAt(i));
            }
        }
        return best;
    }

    /** "Tanecik ile tanıtım turu": takvim → hava → Bahçelerim → Elek → mikrofon → elek raporu → Zeytin Ligi → Sohbet → Tezgâh → kapanış. */
    void startTanecikTour() {
        if (tanecik == null) return;
        if (!TanecikWalker.enabled(this)) TanecikWalker.setEnabled(this, true);
        if (!"HOME".equals(currentSection)) showSection("HOME");
        tanecik.startTour(TanecikTour.steps(), new TanecikWalker.TourHost() {
            @Override public void showSection(String section) {
                if (!section.equals(currentSection)) ProducerFeedActivity.this.showSection(section);
            }
            @Override public View find(String tag) {
                return getWindow().getDecorView().findViewWithTag(tag);
            }
            @Override public void openReport() {
                startActivity(new Intent(ProducerFeedActivity.this, BuyersActivity.class)
                        .putExtra(BuyersActivity.EXTRA_REPORT, true).putExtra(BuyersActivity.EXTRA_TOUR, true));
            }
            @Override public void openElekGuide() {
                long garden = 0;
                try { garden = loadHomeGardenSnapshot().id; } catch (RuntimeException ignored) { }
                startActivity(new Intent(ProducerFeedActivity.this, ElekActivity.class)
                        .putExtra("garden_id", garden).putExtra(TanecikGuide.EXTRA, true));
            }
            @Override public View scroller() {
                return tourScroller();
            }
            @Override public void openTezgahGuide() {
                // Tur kipi: son ekran/rol değişmez, yedek sorulmaz, bilgisayar servisi başlamaz; gösterim bitince kapanır.
                startActivity(new Intent(ProducerFeedActivity.this, TezgahHomeActivity.class)
                        .putExtra(TanecikGuide.EXTRA, true));
            }
            @Override public void tourEnded() {
                if (!"HOME".equals(currentSection)) ProducerFeedActivity.this.showSection("HOME");
                updateTanecik();
            }
            @Override public void tourCompleted() {
                // Turun sonu: "Hadi bir dene: 'Bugün suladık' de". Zeytin anladığını gösterir; KAYIT YAPMAZ.
                ProducerFeedActivity.this.practiceAfterTour();
            }
        });
        updateTanecik();
    }

    private void setSeasonReportOpen(boolean open) {
        seasonReportOpen = open;
        updateTanecik();
        if (open && seasonReportBack == null) {
            seasonReportBack = BackCompat.register(this, () -> showSection("REPORTS"));
        } else if (!open && seasonReportBack != null) {
            BackCompat.unregister(this, seasonReportBack);
            seasonReportBack = null;
        }
    }

    private void openSeasonReport() {
        if (contentHost == null) return;
        contentHost.removeAllViews();
        contentHost.addView(new SeasonReportView(this, loadSeasonReportData(), new SeasonReportView.Actions() {
            @Override public void back() { showSection("REPORTS"); }
            @Override public void addElek() { showSection("ELEK"); }
            @Override public void convertElek() { showElekToSaleDialog(); }
            @Override public void detailedReport() { startActivity(new Intent(ProducerFeedActivity.this, ReportActivity.class)); }
            @Override public void operationHistory() { startActivity(new Intent(ProducerFeedActivity.this, OperationHistoryActivity.class)); }
            @Override public void seasonPicker() { showSeasonPicker(); }
        }), match());
        setSeasonReportOpen(true);
    }

    /** Sezon Raporum → satışı olmayan elekleri seçip toplu satışa dönüştür (tahsilat: henüz değil). */
    private void showElekToSaleDialog() {
        final ElekSaleBridge bridge = new ElekSaleBridge(db);
        final java.util.List<ElekSaleBridge.Pending> pending = bridge.pending(db.getActiveSeasonYear());
        if (pending.isEmpty()) {
            Toast.makeText(this, "Satışa dönüştürülecek elek kaydı yok.", Toast.LENGTH_SHORT).show();
            return;
        }
        String[] labels = new String[pending.size()];
        final boolean[] checked = new boolean[pending.size()];
        for (int i = 0; i < labels.length; i++) {
            ElekSaleBridge.Pending p = pending.get(i);
            labels[i] = p.garden + " · " + ElekInsights.formatDate(p.date, true) + " · "
                    + SeasonReportModel.kg(p.kg) + " · " + SeasonReportModel.tl(p.total);
        }
        final android.app.AlertDialog dialog = new android.app.AlertDialog.Builder(this)
                .setTitle("Sattığın elekleri işaretle")
                .setMultiChoiceItems(labels, checked, (d, which, isChecked) -> {
                    checked[which] = isChecked;
                    int count = 0; for (boolean c : checked) if (c) count++;
                    android.widget.Button b = ((android.app.AlertDialog) d).getButton(android.app.AlertDialog.BUTTON_POSITIVE);
                    if (b != null) { b.setText(ElekSaleModel.bulkButton(count)); b.setEnabled(count > 0); }
                })
                .setPositiveButton(ElekSaleModel.bulkButton(0), (d, w) -> {
                    int created = 0, failed = 0;
                    String uid = db.getActiveOwnerUid() == null ? "" : db.getActiveOwnerUid();
                    for (int i = 0; i < checked.length; i++) {
                        if (!checked[i]) continue;
                        long saleId = bridge.createSale(pending.get(i).elekId, ElekSaleModel.PAY_NONE, 0, "");
                        if (saleId > 0) {
                            created++;
                            try {
                                com.google.firebase.auth.FirebaseUser user = com.google.firebase.auth.FirebaseAuth.getInstance().getCurrentUser();
                                if (user != null && user.getUid().equals(uid)) new ProductionCloudRepository(db).syncSaleByLocalId(uid, saleId);
                            } catch (Exception ignored) { }
                        } else if (saleId != ElekSaleBridge.ALREADY_CONVERTED) failed++;
                    }
                    Toast.makeText(this, created + " satış oluşturuldu" + (failed > 0 ? ", " + failed + " elek dönüştürülemedi" : "")
                            + ". Tahsilatı satış kayıtlarından güncelleyebilirsin.", Toast.LENGTH_LONG).show();
                    openSeasonReport();
                })
                .setNegativeButton("Vazgeç", null)
                .create();
        dialog.setOnShowListener(d -> dialog.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setEnabled(false));
        dialog.show();
    }

    // ============================================================
    // SEZON SATIŞLARI DÖKÜMÜ (Ana sayfa "Bu Sezon" → Satış)
    // ============================================================

    private List<SeasonSalesModel.Line> loadSeasonSaleLines() {
        List<SeasonSalesModel.Line> out = new ArrayList<>();
        Cursor c = null;
        try {
            c = db.getSeasonSaleLines();
            while (c != null && c.moveToNext()) {
                SeasonSalesModel.Line l = new SeasonSalesModel.Line();
                l.id = c.getLong(0); l.date = c.getString(1); l.garden = c.getString(2);
                l.kg = c.getDouble(3); l.net = c.getDouble(4); l.sourceElekId = c.getLong(5);
                l.note = c.getString(6); l.elekExists = c.getInt(7) == 1; l.buyer = c.getString(8);
                out.add(l);
            }
        } catch (RuntimeException e) {
            android.util.Log.w("SeasonSales", "Satış dökümü okunamadı", e);
        } finally {
            if (c != null) c.close();
        }
        SeasonSalesModel.markDuplicates(out);
        return out;
    }

    /** Satış toplamının dökümü: her satış kaynağıyla (elekten / elle / eleği silinmiş); yanlış olan silinebilir. */
    private void showSeasonSales() {
        final List<SeasonSalesModel.Line> lines = loadSeasonSaleLines();
        SeasonSalesModel.Summary sum = SeasonSalesModel.summarize(lines);

        ScrollView scroll = new ScrollView(this);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(20), dp(8), dp(20), dp(8));
        scroll.addView(box);

        TextView total = text("Toplam " + SeasonSalesModel.tl(sum.total) + " · " + sum.count + " satış", 17, TEXT, true);
        box.addView(total);
        TextView explain = text(SeasonSalesModel.explain(sum), 14, MUTED, false);
        explain.setPadding(0, dp(6), 0, dp(10));
        box.addView(explain);

        final android.app.AlertDialog[] dialog = new android.app.AlertDialog[1];
        for (final SeasonSalesModel.Line l : lines) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.VERTICAL);
            row.setPadding(dp(14), dp(12), dp(14), dp(12));
            boolean warn = l.kind() != SeasonSalesModel.Kind.ELEK;
            row.setBackground(round(CARD, 14, warn ? GreenTheme.color(R.color.zd_warning) : BORDER));

            LinearLayout top = new LinearLayout(this);
            top.setGravity(android.view.Gravity.CENTER_VERTICAL);
            TextView when = text(SeasonSalesModel.date(l.date) + (l.garden.isEmpty() ? "" : " · " + l.garden), 14, TEXT, true);
            top.addView(when, new LinearLayout.LayoutParams(0, -2, 1));
            top.addView(text(SeasonSalesModel.tl(l.net), 15, GREEN, true));
            row.addView(top);

            String detail = SeasonSalesModel.kg(l.kg) + (l.buyer.isEmpty() ? "" : " · " + l.buyer);
            row.addView(text(detail, 13, MUTED, false));
            TextView tag = text(SeasonSalesModel.tag(l), 12,
                    warn ? GreenTheme.color(R.color.zd_warning) : GREEN, true);
            tag.setPadding(0, dp(4), 0, 0);
            row.addView(tag);

            row.setContentDescription(SeasonSalesModel.date(l.date) + ", " + l.garden + ", "
                    + SeasonSalesModel.tl(l.net) + ", " + SeasonSalesModel.tag(l) + ". Silmek için dokun.");
            row.setOnClickListener(v -> askDeleteSeasonSale(l, dialog[0]));

            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
            lp.setMargins(0, dp(6), 0, 0);
            box.addView(row, lp);
        }
        if (!lines.isEmpty()) {
            TextView hint = text("Yanlış ya da çift girilmiş satışa dokunarak silebilirsin.", 12, MUTED, false);
            hint.setPadding(0, dp(10), 0, 0);
            box.addView(hint);
        }

        dialog[0] = new android.app.AlertDialog.Builder(this)
                .setTitle("Bu sezonun satışları")
                .setView(scroll)
                .setPositiveButton("Kapat", null)
                .create();
        dialog[0].show();
    }

    private void askDeleteSeasonSale(SeasonSalesModel.Line l, android.app.AlertDialog list) {
        String msg = SeasonSalesModel.date(l.date) + (l.garden.isEmpty() ? "" : " · " + l.garden)
                + "\n" + SeasonSalesModel.kg(l.kg) + " · " + SeasonSalesModel.tl(l.net)
                + "\n" + SeasonSalesModel.tag(l)
                + (l.kind() == SeasonSalesModel.Kind.ELEK
                    ? "\n\nBu satış bir elek kaydından oluştu. Satış silinir; elek kaydı kalır ve istersen yeniden satışa dönüştürebilirsin."
                    : "")
                + "\n\nSatışa bağlı alacak kaydı da silinir. Bu işlem geri alınamaz.";
        new android.app.AlertDialog.Builder(this)
                .setTitle("Satış silinsin mi?")
                .setMessage(msg)
                .setPositiveButton("Satışı sil", (d, w) -> {
                    boolean ok;
                    try { ok = new ElekSaleBridge(db).deleteSaleWithReceivables(l.id); }
                    catch (RuntimeException e) { ok = false; }
                    Toast.makeText(this, ok ? "Satış silindi." : "Satış silinemedi.", Toast.LENGTH_SHORT).show();
                    if (!ok) return;
                    // Silme bilgisi buluta hemen gitsin (internet yoksa sonraki eşitlemede).
                    try {
                        com.google.firebase.auth.FirebaseUser user = com.google.firebase.auth.FirebaseAuth.getInstance().getCurrentUser();
                        if (user != null) new PrivateCloudSyncManager(db).sync(user.getUid(), null);
                    } catch (RuntimeException ignored) { }
                    if (list != null) list.dismiss();
                    refreshCurrentSection();
                    showSeasonSales();
                })
                .setNegativeButton("Vazgeç", null)
                .show();
    }

    private SeasonReportModel.Data loadSeasonReportData() {
        SeasonReportModel.Data d = new SeasonReportModel.Data();
        d.season = db.getActiveSeasonYear();
        d.expenses = db.getTotalExpenses();
        d.harvestKg = db.getSeasonHarvestKgWithElek();   // elek dahil, ana ekranla aynı rakam
        d.salesRevenue = db.getTotalSalesRevenue();
        d.soldKg = db.getTotalSoldKg();
        d.realSaleCount = db.getRealSaleCount();
        d.received = db.getTotalAmountReceived();
        d.openReceivable = db.getTotalOpenReceivableBalance();
        d.brineInKg = db.getTotalBrineOliveKg();
        d.brineReadyKg = db.getTotalReadyBrineKg();
        d.brineCost = db.getTotalBrineCost();
        d.brineBatches = db.getActiveBrineBatchCount();
        String uid = db.getActiveOwnerUid() == null ? "" : db.getActiveOwnerUid();
        java.util.Map<String, Double> elekByGarden = new java.util.HashMap<>();
        Cursor elek = null;
        try {
            elek = new ElekRepository(db).getArchiveRecords(d.season, -1, uid);
            while (elek != null && elek.moveToNext()) {
                double kg = getDouble(elek, "total_kg");
                d.elekKg += kg;
                d.elekRevenue += getDouble(elek, "total_revenue");
                String name = getString(elek, "garden_name", "");
                elekByGarden.put(name, (elekByGarden.containsKey(name) ? elekByGarden.get(name) : 0d) + kg);
            }
        } catch (RuntimeException ignored) {
            // Elek arşivi okunamazsa özet elek olmadan gösterilir.
        } finally {
            if (elek != null) elek.close();
        }
        Cursor c = null;
        try {
            c = gardenRepository.getGardenSummaries();
            while (c != null && c.moveToNext()) {
                SeasonReportModel.Garden g = new SeasonReportModel.Garden();
                g.name = getString(c, "name", "Bahçe");
                g.operationCost = getDouble(c, "total_cost");
                g.harvestKg = getDouble(c, "harvest_with_elek");
                Double kg = elekByGarden.get(g.name);
                g.elekKg = kg == null ? 0 : kg;
                d.gardens.add(g);
            }
        } catch (RuntimeException ignored) {
        } finally {
            if (c != null) c.close();
        }
        return d;
    }

    // =========================================================
    // PROFİL
    // =========================================================

    // Content identity only, never an authorization cache. Read the same profile sources as the view.
    private String settingsFingerprint() {
        SessionManager session = new SessionManager(this);
        FirebaseUser user = firebaseAuth == null ? null : firebaseAuth.getCurrentUser();
        Map<String, ?> photo = getSharedPreferences("zeytin_profile_prefs", MODE_PRIVATE).getAll();
        return java.util.Arrays.asList(session.getSessionType(), session.getUserUid(), session.getUserName(),
                session.getUserEmail(), currentUserName(), user == null ? null : user.getEmail(),
                user == null ? null : user.getPhoneNumber(), user == null ? null : user.getPhotoUrl(),
                db.getSetting("user_province", ""), db.getSetting("user_district", ""),
                db.getActiveSeasonYear(), new java.util.TreeMap<>(photo)).toString();
    }

    private SettingsView buildProfileSection(ModerationAccess.Access access) {
        SessionManager session = new SessionManager(this);
        FirebaseUser user = firebaseAuth == null ? null : firebaseAuth.getCurrentUser();
        boolean guest = session.isGuest() || (user != null && user.isAnonymous());
        String name = guest ? session.getDisplayName() : currentUserName();
        if (user == null || TextUtils.isEmpty(user.getDisplayName())) {
            name = safe(session.getUserName(), name);
        }
        String email = guest ? "" : user != null && !TextUtils.isEmpty(user.getEmail())
                ? user.getEmail() : session.getUserEmail();
        String phone = guest || user == null ? "" : user.getPhoneNumber();
        String province = db.getSetting("user_province", "");
        String district = db.getSetting("user_district", "");
        String region = guest ? "" : TextUtils.isEmpty(district) ? safe(province, "")
                : district + (TextUtils.isEmpty(province) ? "" : " / " + province);
        View avatar = new ProfilePhotoManager(this, firebaseAuth, session).createAvatarView(
                52, 22, user == null ? "" : user.getUid(), name, GREEN_SOFT, GREEN, TEXT);
        return new SettingsView(this, avatar, name, phone, email, region,
                db.getActiveSeasonYear(), this::showSeasonPicker, this::openZeytinAssistant, access);
    }

    // =========================================================
    // ALT MENÜ
    // =========================================================

    // ---- Alt menü: "yüzen ada" (A tasarımı) ----
    // Kenarlardan boşluklu, köşeleri yuvarlak, gölgeli bir ada; seçili sekmeyi gösteren TEK bir kapsül sekmeler
    // arasında yana kayar; ortadaki asistan düğmesi adanın üst kenarından taşar (oyuksuz).
    private static final int NAV_ADA_YUKSEKLIK = 64;
    /** Asistan düğmesinin adanın üstüne taşma payı: satır bu kadar yukarı uzar ki taşan kısım da dokunulabilsin. */
    private static final int NAV_ORB_TASMA = 24;
    private static final int NAV_DIS_YUKSEKLIK = 64 + 10 + 24;
    private static final int NAV_ADA_YAN = 12;
    private static final int NAV_ADA_ALT = 10;
    private static final int NAV_GOLGE = 8;
    private static final int NAV_KAPSUL_EN = 56;
    private static final int NAV_KAPSUL_BOY = 30;

    private android.widget.FrameLayout navDisKap;
    /** Adanın üst kenarındaki görünmez çizgi: Tanecik bunun üstünde yürür (eskiden menünün üst kenarıydı). */
    private View navZeminIsareti;
    private NavAdaZemin navAdaZemin;
    private View navKapsul;
    private float navKapsulX = Float.NaN;

    private LinearLayout buildBottomNav() {
        android.widget.FrameLayout dis = new android.widget.FrameLayout(this);
        dis.setClipChildren(false);
        dis.setClipToPadding(false);
        // Şeffaf: üstteki taşma şeridinin arkasında sayfa içeriği görünür (bkz. negatif üst boşluk).
        dis.setBackgroundColor(Color.TRANSPARENT);
        navDisKap = dis;

        // Ada zemini (gölge payı kadar taşar). Asistan düğmesi üst kenardan taşar; arkasında oyuk YOK: düğmenin üst
        // yarısının arkasında sayfa içeriği akar, alt yarısı adanın üstünde durur (oyuk açılınca koyu daire kalıyordu
        // ve asistan açılıp düğme büyürken yanlış yere çiziliyordu).
        navAdaZemin = new NavAdaZemin(this, GreenTheme.color(R.color.zd_nav), GreenTheme.color(R.color.zd_border),
                dp(24), dp(NAV_GOLGE));
        android.widget.FrameLayout.LayoutParams zp = new android.widget.FrameLayout.LayoutParams(
                -1, dp(NAV_ADA_YUKSEKLIK + 2 * NAV_GOLGE), Gravity.BOTTOM);
        zp.leftMargin = dp(NAV_ADA_YAN - NAV_GOLGE);
        zp.rightMargin = dp(NAV_ADA_YAN - NAV_GOLGE);
        zp.bottomMargin = dp(NAV_ADA_ALT - NAV_GOLGE);
        dis.addView(navAdaZemin, zp);

        navZeminIsareti = new View(this);
        navZeminIsareti.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        android.widget.FrameLayout.LayoutParams ip = new android.widget.FrameLayout.LayoutParams(-1, 1, Gravity.BOTTOM);
        ip.bottomMargin = dp(NAV_ADA_ALT + NAV_ADA_YUKSEKLIK) - 1;
        dis.addView(navZeminIsareti, ip);

        // Kayan kapsül: sekmelerin altında tek bir görünüm; konumu seçili sekmenin simgesine göre ayarlanır.
        navKapsul = new View(this);
        navKapsul.setBackground(round(NAV_ACTIVE, 15, Color.TRANSPARENT));
        navKapsul.setAlpha(0f);
        navKapsul.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        dis.addView(navKapsul, new android.widget.FrameLayout.LayoutParams(dp(NAV_KAPSUL_EN), dp(NAV_KAPSUL_BOY)));

        // Satır adadan NAV_ORB_TASMA kadar yüksek: sekmeler alta (adanın içine) hizalı, asistan düğmesi tepeye uzanır.
        LinearLayout nav = row();
        nav.setGravity(Gravity.BOTTOM);
        nav.setClipChildren(false);
        nav.setClipToPadding(false);
        android.widget.FrameLayout.LayoutParams np = new android.widget.FrameLayout.LayoutParams(
                -1, dp(NAV_ADA_YUKSEKLIK + NAV_ORB_TASMA), Gravity.BOTTOM);
        np.leftMargin = dp(NAV_ADA_YAN + 4);
        np.rightMargin = dp(NAV_ADA_YAN + 4);
        np.bottomMargin = dp(NAV_ADA_ALT);
        dis.addView(nav, np);
        // Sekmeler yerleşince (ilk açılış, döndürme) kapsül ve oyuk yerine oturur; hareketsiz.
        nav.addOnLayoutChangeListener((v, l, t, rr, bb, ol, ot, or, ob) -> navKapsulYerlestir(false));
        return nav;
    }

    /**
     * Kapsülü seçili sekmenin simgesinin arkasına koyar; kay=true ise eski yerinden kayarak gider (Overshoot).
     * Seçili sekme menüde değilse (Sohbet, Ayarlar) kapsül söner.
     */
    private void navKapsulYerlestir(boolean kay) {
        if (bottomNav == null || navKapsul == null || navDisKap == null) {
            return;
        }
        View item = bottomNav.findViewWithTag(TanecikTour.NAV + currentSection);
        if (!(item instanceof LinearLayout) || ((LinearLayout) item).getChildCount() == 0 || item.getWidth() == 0) {
            navKapsul.animate().alpha(0f).setDuration(150).start();
            navKapsulX = Float.NaN;
            return;
        }
        View simge = ((LinearLayout) item).getChildAt(0);
        float x = bottomNav.getLeft() + item.getLeft() + simge.getLeft();
        float y = bottomNav.getTop() + item.getTop() + simge.getTop();
        navKapsul.setY(y);
        boolean ilk = Float.isNaN(navKapsulX);
        if (!kay || ilk) {
            navKapsul.animate().cancel();
            navKapsul.setX(x);
            navKapsul.animate().alpha(1f).setDuration(ilk && kay ? 160 : 0).start();
        } else {
            navKapsul.setAlpha(1f);
            navKapsul.animate()
                    .x(x)
                    .setDuration(320)
                    .setInterpolator(new android.view.animation.OvershootInterpolator(1.1f))
                    .start();
            // Kayarken hafif esneme: yatayda uzayıp toplanır (sıvı hissi).
            navKapsul.setScaleX(1.18f);
            navKapsul.animate().scaleX(1f);
        }
        navKapsulX = x;
    }


    /** Alt menü en son hangi sekmeyle çizildi: yeni sekme "açılır", eskisi "söner" (Claude tarzı oynama). */
    private String navSonBolum = null;
    private String navOncekiBolum = null;

    private void refreshBottomNav() {
        if (bottomNav == null) {
            return;
        }

        navOncekiBolum = navSonBolum;
        navSonBolum = currentSection;
        bottomNav.removeAllViews();
        bottomNav.addView(navItem(R.drawable.ic_home_nav, "Ana Sayfa", "HOME"), navWeight());
        bottomNav.addView(navItem(R.drawable.ic_garden_nav, "Bahçelerim", "GARDENS"), navWeight());

        LinearLayout assistantItem = new LinearLayout(this);
        assistantItem.setOrientation(LinearLayout.VERTICAL);
        // Alttan hizalı: düğme + yazı adadan yüksek olduğu için düğme üst kenardan taşar (oyuğun içine).
        assistantItem.setGravity(Gravity.CENTER_HORIZONTAL | Gravity.BOTTOM);
        assistantItem.setClipChildren(false);
        // Yazı diğer sekme yazılarıyla aynı hizada (sekme: 30 kapsül + 5 + yazı, 64 içinde ortalı → alttan 8).
        assistantItem.setPadding(0, 0, 0, dp(8));
        ZeytinAssistantOrbView plus = new ZeytinAssistantOrbView(this);
        assistantOrb = plus;
        plus.setTag(TanecikTour.TAG_MIKROFON);
        plus.setContentDescription("Zeytin Asistanını aç. İşlem eklemek için uzun bas.");
        plus.setElevation(dp(8));
        // 60 dp düğme; merkezi adanın üst kenarının ~10 dp altında (yarısından fazlası adanın içinde). Satır 88 dp:
        // üstten 4 + düğme 60 + 3 + yazı ~13 + alt 8 → yazı diğer sekme yazılarıyla aynı hizada kalır.
        LinearLayout.LayoutParams orbParams = new LinearLayout.LayoutParams(dp(60), dp(60));
        orbParams.bottomMargin = 0;
        assistantItem.addView(plus, orbParams);
        TextView assistantLabel = text("Asistan", 11, MUTED, false);
        assistantNavLabel = assistantLabel;
        assistantLabel.setGravity(Gravity.CENTER);
        assistantLabel.setSingleLine(true);
        assistantLabel.setIncludeFontPadding(false);
        assistantLabel.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        LinearLayout.LayoutParams assistantLabelParams = new LinearLayout.LayoutParams(-1, -2);
        assistantLabelParams.topMargin = dp(3);
        assistantItem.addView(assistantLabel, assistantLabelParams);
        bottomNav.addView(assistantItem, new LinearLayout.LayoutParams(dp(64), -1));

        plus.setOnClickListener(v -> {
            if (
                    zeytinAssistant != null
                            && zeytinAssistant.isOpen()
            ) {
                zeytinAssistant.orbTap();

            } else {
                openZeytinAssistant();
                maybeHintQuickCreate();
            }
        });

        plus.setOnLongClickListener(v -> {
            if (zeytinAssistant != null) {
                zeytinAssistant.stop();
            }

            showQuickCreateMenu();

            return true;
        });

        // Elek, mikrofonun sağında (2 sol + mikrofon + 2 sağ dengesi). Sohbet ve Ayarlar artık sağ üstte.
        bottomNav.addView(navItem(R.drawable.ic_elek_nav, "Elek", "ELEK"), navWeight());
        bottomNav.addView(navItem(R.drawable.ic_league_nav, "Zeytin Ligi", "REPORTS"), navWeight());
        final boolean kay = navOncekiBolum != null && !navOncekiBolum.equals(currentSection);
        bottomNav.post(() -> navKapsulYerlestir(kay));
    }

    private LinearLayout navItem(int icon, String label, String section) {
        boolean active = section.equals(currentSection);
        LinearLayout item = new LinearLayout(this);
        item.setOrientation(LinearLayout.VERTICAL);
        item.setGravity(Gravity.CENTER);
        item.setContentDescription(label);
        item.setTag(TanecikTour.NAV + section);   // Tanecik turu bu düğmeye basar
        item.setSelected(active);

        // Claude tarzı (Material 3) gösterge: yalnız SİMGENİN arkasında ince bir kapsül; yazı altta, kapsülün dışında.
        // Seçili: simge yeşil, yazı beyaz yarı kalın. Diğerleri gri ve ince. Pasifte kapsül şeffaf.
        android.widget.FrameLayout pill = new android.widget.FrameLayout(this);
        // Kapsül artık tek ve ortak (navKapsul): sekmeler arasında kayar. Buradaki yuva yalnız simgeyi taşır.
        boolean yeniAcilan = active && navOncekiBolum != null && !section.equals(navOncekiBolum);
        pill.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);

        ImageView image = new ImageView(this);
        image.setImageResource(icon);
        image.setColorFilter(active ? GREEN : MUTED);
        image.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        pill.addView(image, new android.widget.FrameLayout.LayoutParams(dp(22), dp(22), Gravity.CENTER));

        TextView title = text(label, 11, active ? TEXT : MUTED, active);
        title.setGravity(Gravity.CENTER);
        // Tek satır; dar ekranda sığmazsa yazı biraz küçülür ("Bahçelerim", "Zeytin Ligi" kesilmesin).
        title.setSingleLine(true);
        if (android.os.Build.VERSION.SDK_INT >= 26) {
            title.setAutoSizeTextTypeUniformWithConfiguration(9, 11, 1, android.util.TypedValue.COMPLEX_UNIT_SP);
        }
        title.setIncludeFontPadding(false);
        title.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);

        item.addView(pill, new LinearLayout.LayoutParams(dp(56), dp(30)));
        LinearLayout.LayoutParams labelParams = new LinearLayout.LayoutParams(-1, -2);
        labelParams.topMargin = dp(5);
        item.addView(title, labelParams);
        navHareketi(item, pill, image, yeniAcilan);
        item.setOnClickListener(v -> {
            // Elek artık alt menülü bir sekme; kayıt formu sekmeden açılır.
            showSection(section);
        });
        return item;
    }

    /**
     * Sekme hareketi: dokunurken simge yuvası hafifçe içeri basılır (%92); yeni seçilen sekmenin simgesi bir an
     * büyüyüp (%122) yerine oturur. Kapsülün kayması navKapsulYerlestir'de. Telefonun "animasyonları kapat"
     * ayarında Android süreleri sıfırlar.
     */
    private void navHareketi(LinearLayout item, View pill, ImageView image, boolean yeniAcilan) {
        item.setOnTouchListener((v, e) -> {
            int a = e.getActionMasked();
            if (a == android.view.MotionEvent.ACTION_DOWN) {
                pill.animate().scaleX(0.92f).scaleY(0.92f).setDuration(90).start();
            } else if (a == android.view.MotionEvent.ACTION_UP || a == android.view.MotionEvent.ACTION_CANCEL) {
                pill.animate().scaleX(1f).scaleY(1f).setDuration(140).start();
            }
            return false;
        });
        if (yeniAcilan) {
            image.animate()
                    .scaleX(1.22f)
                    .scaleY(1.22f)
                    .setStartDelay(90)
                    .setDuration(130)
                    .withEndAction(() -> image.animate()
                            .scaleX(1f)
                            .scaleY(1f)
                            .setStartDelay(0)
                            .setDuration(220)
                            .setInterpolator(new android.view.animation.OvershootInterpolator(3f))
                            .start())
                    .start();
        }
    }

    private LinearLayout.LayoutParams navWeight() {
        // Sekmeler adanın yüksekliğinde (satır asistan için daha yüksek; sekmeler alta hizalı).
        return new LinearLayout.LayoutParams(
                0,
                dp(NAV_ADA_YUKSEKLIK),
                1
        );
    }

    private long assistantActiveGardenId() {
        try {
            return Long.parseLong(
                    db.getSetting(
                            homeActiveGardenSettingKey(),
                            "0"
                    )
            );

        } catch (Exception ignored) {
            return 0;
        }
    }

    /** Alt menüdeki asistan yazısı: kapalıyken "Asistan", açıkken durumu (Siri gibi). Diğer sekmelerle aynı stil. */
    private void assistantNavLabel(ZeytinAssistantConversation.State state) {
        if (assistantNavLabel == null) {
            return;
        }
        String label;
        if (state == null) {
            label = "Asistan";
        } else {
            switch (state) {
                case LISTENING: label = "Dinliyor"; break;
                case PROCESSING: label = "Düşünüyor"; break;
                case ANSWERING: label = "Konuşuyor"; break;
                case ERROR: label = "Tekrar dene"; break;
                default: label = "Dokun"; break;
            }
        }
        assistantNavLabel.setText(label);
        assistantNavLabel.setTextColor(state == null ? MUTED : GREEN);
        assistantNavLabel.setTypeface(Typeface.DEFAULT, state == null ? Typeface.NORMAL : Typeface.BOLD);
    }

    private void openZeytinAssistant() {
        ensureZeytinAssistant();
        zeytinAssistant.show();
    }

    /** Tanecik turunun sonu: alıştırma paneli (kayıt yapılmaz). */
    void practiceAfterTour() {
        if (isFinishing()) {
            return;
        }
        ensureZeytinAssistant();
        zeytinAssistant.practice();
    }

    private void ensureZeytinAssistant() {
        if (zeytinAssistant == null) {

            zeytinAssistant =
                    new ZeytinAssistantController(
                            this,
                            new ZeytinAssistantController.Host() {

                                public void visual(
                                        ZeytinAssistantConversation.State state
                                ) {
                                    if (assistantOrb != null) {
                                        assistantOrb.state(
                                                state
                                        );
                                    }
                                    if (assistantOpen) {
                                        assistantNavLabel(state);
                                    }
                                }

                                public int navTopOnScreen() {
                                    if (bottomNav == null || bottomNav.getHeight() == 0 || !bottomNav.isShown()) {
                                        return -1;
                                    }
                                    int[] at = new int[2];
                                    bottomNav.getLocationOnScreen(at);
                                    return at[1];
                                }

                                public void opened(boolean open) {
                                    assistantOpen = open;
                                    if (assistantOrb != null) {
                                        assistantOrb.open(open);
                                        // Siri gibi: düğme yerinde büyür ve canlanır; kapanınca eski hâline döner.
                                        assistantOrb.animate()
                                                .scaleX(open ? 1.16f : 1f)
                                                .scaleY(open ? 1.16f : 1f)
                                                .translationY(open ? -dp(4) : 0)
                                                .setDuration(open ? 380 : 260)
                                                .setInterpolator(new android.view.animation.OvershootInterpolator(open ? 1.4f : 0f))
                                                .start();
                                    }
                                    assistantNavLabel(open ? ZeytinAssistantConversation.State.LISTENING : null);
                                }

                                public void rms(
                                        float level
                                ) {
                                    if (assistantOrb != null) {
                                        assistantOrb.rms(
                                                level
                                        );
                                    }
                                }

                                public String owner() {
                                    return db.getActiveOwnerUid();
                                }

                                public int season() {
                                    return db.getActiveSeasonYear();
                                }

                                public long activeGarden() {
                                    return assistantActiveGardenId();
                                }

                                public void navigate(
                                        String target,
                                        long gardenId
                                ) {
                                    switch (target) {

                                        case "HOME":
                                        case "GARDENS":
                                        case "MARKET":
                                        case "MEYDAN":
                                        case "REPORTS":
                                            showSection(target);
                                            return;

                                        case "Sulama":
                                        case "Gübre":
                                        case "İlaçlama":
                                            openOperationForGarden(
                                                    target,
                                                    gardenId
                                            );
                                            return;

                                        case "HARVEST":
                                            openHarvestForGarden(
                                                    gardenId
                                            );
                                            return;

                                        default:
                                            break;
                                    }

                                    Intent intent;

                                    if ("ELEK".equals(target)) {

                                        intent =
                                                new Intent(
                                                        ProducerFeedActivity.this,
                                                        ElekActivity.class
                                                );

                                    } else if ("SALE".equals(target)) {

                                        intent =
                                                new Intent(
                                                        ProducerFeedActivity.this,
                                                        SaleActivity.class
                                                );

                                    } else if ("BRINE".equals(target)) {

                                        intent =
                                                new Intent(
                                                        ProducerFeedActivity.this,
                                                        BrineActivity.class
                                                );

                                    } else {
                                        return;
                                    }

                                    if (gardenId > 0) {
                                        intent.putExtra(
                                                "garden_id",
                                                gardenId
                                        );
                                    }

                                    startActivity(intent);
                                }

                                @Override
                                public void openElekEntry(long gardenId, ElekVoiceEntry entry) {
                                    Intent intent = new Intent(ProducerFeedActivity.this, ElekActivity.class);
                                    if (gardenId > 0) intent.putExtra("garden_id", gardenId);
                                    intent.putExtra(ElekActivity.EXTRA_VOICE_KG, entry.kg);
                                    intent.putExtra(ElekActivity.EXTRA_VOICE_SOLD, entry.sold == null ? -1 : (entry.sold ? 1 : 0));
                                    intent.putExtra(ElekActivity.EXTRA_VOICE_BUYER, entry.buyer);
                                    intent.putExtra(ElekActivity.EXTRA_VOICE_PRICE, entry.price);
                                    startActivity(intent);
                                }

                                @Override
                                public void openElekVoice(long gardenId) {
                                    Intent intent = new Intent(ProducerFeedActivity.this, ElekActivity.class);
                                    if (gardenId > 0) intent.putExtra("garden_id", gardenId);
                                    intent.putExtra(ElekActivity.EXTRA_VOICE_START, true);
                                    startActivity(intent);
                                }

                                @Override
                                public void openRecordForm(VoiceRecordDialog d, long gardenId) {
                                    Intent intent;
                                    switch (d.kind) {
                                        case HARVEST:
                                            intent = new Intent(ProducerFeedActivity.this, HarvestActivity.class);
                                            if (d.grades() != null) intent.putExtra(HarvestActivity.EXTRA_VOICE_KG, d.grades());
                                            intent.putExtra(HarvestActivity.EXTRA_VOICE_TOTAL, d.number("kg"));
                                            intent.putExtra(HarvestActivity.EXTRA_VOICE_DAY_OFFSET, d.dayOffset());
                                            intent.putExtra(HarvestActivity.EXTRA_VOICE_LABOR, d.number("labor"));
                                            intent.putExtra(HarvestActivity.EXTRA_VOICE_TRANSPORT, d.number("transport"));
                                            break;
                                        case BRINE:
                                            intent = new Intent(ProducerFeedActivity.this, BrineActivity.class);
                                            intent.putExtra(BrineActivity.EXTRA_VOICE_OLIVE_KG, d.number("olive"));
                                            intent.putExtra(BrineActivity.EXTRA_VOICE_SALT_KG, d.number("salt"));
                                            intent.putExtra(BrineActivity.EXTRA_VOICE_WATER_L, d.number("water"));
                                            intent.putExtra(BrineActivity.EXTRA_VOICE_VARIETY, d.text("variety"));
                                            break;
                                        case GARDEN:
                                            intent = new Intent(ProducerFeedActivity.this, AddGardenActivity.class);
                                            intent.putExtra(AddGardenActivity.EXTRA_VOICE_NAME, d.text("name"));
                                            intent.putExtra(AddGardenActivity.EXTRA_VOICE_TREES, d.number("trees"));
                                            intent.putExtra(AddGardenActivity.EXTRA_VOICE_VARIETY, d.text("variety"));
                                            intent.putExtra(AddGardenActivity.EXTRA_VOICE_AREA, d.number("area"));
                                            break;
                                        default:
                                            intent = new Intent(ProducerFeedActivity.this, CreatePostActivity.class);
                                            intent.putExtra("draft_content", d.text("text"));
                                    }
                                    if (gardenId > 0) intent.putExtra("garden_id", gardenId);
                                    startActivity(intent);
                                }

                                @Override
                                public long saveOperation(Approval approval, long gardenId, String type, String date, double quantity, String unit, double cost, String note) {
                                    // Onay kapısı: çiftçinin "evet"i olmadan hiçbir karar kayıt yazamaz.
                                    if (!ActionGate.mayWrite(ActionCatalog.ISLEM, approval)) {
                                        return -1;
                                    }
                                    long id;
                                    try { id = db.addOperation((int) gardenId, type, date, quantity, unit, cost, note); }
                                    catch (RuntimeException e) { id = -1; }
                                    if (id > 0) {
                                        try {
                                            FirebaseUser u = FirebaseAuth.getInstance().getCurrentUser();
                                            if (u != null) new OperationCloudRepository(db).syncOperationByLocalId(u.getUid(), id);
                                        } catch (RuntimeException ignored) { }
                                    }
                                    return id;
                                }

                                @Override
                                public void openHarvestEntry(long gardenId, HarvestVoiceEntry entry) {
                                    Intent intent = new Intent(ProducerFeedActivity.this, HarvestActivity.class);
                                    if (gardenId > 0) intent.putExtra("garden_id", gardenId);
                                    intent.putExtra(HarvestActivity.EXTRA_VOICE_KG, entry.kg);
                                    intent.putExtra(HarvestActivity.EXTRA_VOICE_TOTAL, entry.total);
                                    intent.putExtra(HarvestActivity.EXTRA_VOICE_DAY_OFFSET, entry.dayOffset);
                                    startActivity(intent);
                                }

                                @Override
                                public void openOperationEntry(long gardenId, OperationVoiceEntry entry) {
                                    Intent intent = new Intent(ProducerFeedActivity.this, NewOperationActivity.class);
                                    if (gardenId > 0) intent.putExtra("garden_id", gardenId);
                                    intent.putExtra("operation_type", OperationKinds.TYPES[entry.type]);
                                    intent.putExtra(NewOperationActivity.EXTRA_VOICE_DAY_OFFSET, entry.dayOffset);
                                    intent.putExtra(NewOperationActivity.EXTRA_VOICE_QUANTITY, entry.quantity);
                                    intent.putExtra(NewOperationActivity.EXTRA_VOICE_UNIT, entry.unit);
                                    intent.putExtra(NewOperationActivity.EXTRA_VOICE_COST, entry.cost);
                                    intent.putExtra(NewOperationActivity.EXTRA_VOICE_NOTE, entry.formNote());
                                    startActivity(intent);
                                }

                                public void weather(
                                        ZeytinAssistantCommand.Garden garden,
                                        WeatherRepository.ForecastCallback callback
                                ) {
                                    weatherRepository
                                            .loadForecastForGarden(
                                                    garden.id,
                                                    garden.province,
                                                    garden.district,
                                                    garden.neighborhood,
                                                    callback
                                            );
                                }
                            }
                    );
        }

    }

    private void askZeytinAssistant(
            String question
    ) {
        // Paneli mikrofonu başlatmadan açar; soru yazılı olarak gönderilir.
        ensureZeytinAssistant();
        zeytinAssistant.ask(question);
    }

    @Override
    public void onRequestPermissionsResult(
            int requestCode,
            String[] permissions,
            int[] grantResults
    ) {
        super.onRequestPermissionsResult(
                requestCode,
                permissions,
                grantResults
        );

        if (zeytinAssistant != null) {
            zeytinAssistant.permissionResult(
                    requestCode,
                    grantResults
            );
        }
    }

    @Override
    protected void onPause() {
        screenResumed = false;
        updateTanecik();
        if (settingsContent != null) settingsContent.pause();
        // Arka planda dinleme sürmesin (pil ve okuma maliyeti); onResume yeniden başlatır.
        if (cloudRepository != null) cloudRepository.stopLiveSync();
        stopTypingWatch();
        if (zeytinAssistant != null) {
            zeytinAssistant.pause();
        }

        super.onPause();
    }

    @Override
    protected void onStop() {
        if (socialBlocks != null) socialBlocks.stop();
        if (zeytinAssistant != null) {
            zeytinAssistant.stop();
        }

        super.onStop();
    }

    /**
     * Asistana uzun basınca açılan hızlı kayıt sayfası (alttan): en üstte "Söyle, ben yazayım" (asistan),
     * altında simgeli büyük kutular; sık kullanılanlar (Elek, Hasat, Satış) önde.
     */
    private void showQuickCreateMenu() {
        final android.app.Dialog sheet = new android.app.Dialog(this);
        sheet.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(18), dp(10), dp(18), dp(22));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(CARD);
        float r = dp(26);
        bg.setCornerRadii(new float[]{r, r, r, r, 0, 0, 0, 0});
        bg.setStroke(dp(1), BORDER);
        box.setBackground(bg);

        View handle = new View(this);
        handle.setBackground(round(BORDER, 3, BORDER));
        LinearLayout.LayoutParams hp = new LinearLayout.LayoutParams(dp(44), dp(5));
        hp.gravity = Gravity.CENTER_HORIZONTAL;
        hp.bottomMargin = dp(14);
        box.addView(handle, hp);
        box.addView(text("Ne kaydetmek istersin?", 21, TEXT, true));

        // Söyle, ben yazayım: asistan
        LinearLayout voice = new LinearLayout(this);
        voice.setGravity(Gravity.CENTER_VERTICAL);
        voice.setPadding(dp(16), 0, dp(16), 0);
        voice.setBackgroundResource(R.drawable.elek_voice_premium);
        voice.addView(new ElekVoiceOrbView(this).compact(), new LinearLayout.LayoutParams(dp(42), dp(42)));
        LinearLayout vcol = new LinearLayout(this);
        vcol.setOrientation(LinearLayout.VERTICAL);
        vcol.addView(text("Söyle, ben yazayım", 18, 0xFFFFFFFF, true));
        vcol.addView(text("“3 numara 120 kilo sattım” gibi", 13, 0xE6FFFFFF, false));
        LinearLayout.LayoutParams vp = new LinearLayout.LayoutParams(0, -2, 1f);
        vp.leftMargin = dp(12);
        voice.addView(vcol, vp);
        voice.setContentDescription("Söyle, ben yazayım: Zeytin Asistanını aç");
        voice.setOnClickListener(v -> { sheet.dismiss(); openZeytinAssistant(); });
        LinearLayout.LayoutParams vlp = new LinearLayout.LayoutParams(-1, dp(68));
        vlp.topMargin = dp(14);
        box.addView(voice, vlp);

        // İP5: Satış satırının yalnız alt yazısı, yalnız YÜKSEK güvende ("Ali Usta'ya satış · 3 No · 68 TL hazır");
        // yeri ve dokununca açılan ekran aynı. Orta güvende ya da veri yoksa bugünkü yazı.
        String saleLine = null;
        try {
            saleLine = HabitRecords.load(this).saleLine();
        } catch (RuntimeException ignored) {
            saleLine = null;
        }
        Object[][] items = {
                {R.drawable.ic_op_elek, "Elek kaydı", "Kilo, fiyat, satış", ElekActivity.class},
                {R.drawable.ic_op_basket, "Hasat kaydı", "Toplanan kilo", HarvestActivity.class},
                {R.drawable.ic_op_tag, "Satış", saleLine == null ? "Fiyat teklifi, alıcı" : saleLine, SaleActivity.class},
                {R.drawable.ic_op_flask, "İşlem", "İlaçlama, gübre, sulama", NewOperationActivity.class},
                {R.drawable.ic_op_tree, "Bahçe ekle", "Yeni bahçe", AddGardenActivity.class},
                {R.drawable.ic_op_drop, "Salamura", "Kavanoz, tuz, tarih", BrineActivity.class},
                {R.drawable.ic_op_chat, "Sohbet gönderisi", "Meydan'da paylaş", CreatePostActivity.class},
        };
        LinearLayout line = null;
        for (int i = 0; i < items.length; i++) {
            if (i % 2 == 0) {
                line = new LinearLayout(this);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
                lp.topMargin = dp(10);
                box.addView(line, lp);
            }
            final Class<?> target = (Class<?>) items[i][3];
            LinearLayout tile = new LinearLayout(this);
            tile.setOrientation(LinearLayout.VERTICAL);
            tile.setPadding(dp(14), dp(12), dp(12), dp(12));
            tile.setBackground(round(BG, 18, BORDER));
            tile.setClickable(true);
            tile.setFocusable(true);
            ImageView ic = new ImageView(this);
            ic.setImageResource((Integer) items[i][0]);
            ic.setColorFilter(GREEN);
            ic.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(dp(28), dp(28));
            ip.bottomMargin = dp(6);
            tile.addView(ic, ip);
            tile.addView(text((String) items[i][1], 17, TEXT, true));
            TextView sub = text((String) items[i][2], 12, MUTED, false);
            sub.setSingleLine(true);
            sub.setEllipsize(android.text.TextUtils.TruncateAt.END);
            if (target == SaleActivity.class && saleLine != null) {
                // Hazır satış yazısı iki satıra sığar (kutunun yeri değişmez).
                sub.setSingleLine(false);
                sub.setMaxLines(2);
            }
            tile.addView(sub);
            tile.setContentDescription(items[i][1] + ": " + items[i][2]);
            tile.setOnClickListener(v -> { sheet.dismiss(); startActivity(new Intent(this, target)); });
            LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(0, -2, 1f);
            if (i % 2 == 1) tp.leftMargin = dp(10);
            line.addView(tile, tp);
        }
        if (items.length % 2 == 1 && line != null) line.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1f));

        ScrollView scroll = new ScrollView(this);
        scroll.addView(box);
        sheet.setContentView(scroll);
        android.view.Window w = sheet.getWindow();
        if (w != null) {
            // Görünüm gösterilmeden verilir (sıçrama olmasın); alttan kayarak gelir.
            w.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(android.graphics.Color.TRANSPARENT));
            w.setLayout(android.view.WindowManager.LayoutParams.MATCH_PARENT, android.view.WindowManager.LayoutParams.WRAP_CONTENT);
            w.setGravity(Gravity.BOTTOM);
            w.setWindowAnimations(android.R.style.Animation_InputMethod);
            w.setDimAmount(0.55f);
        }
        sheet.show();
    }

    /** Asistan düğmesine ilk dokunuşlarda bir kez: uzun basmanın varlığı öğrensin. */
    private void maybeHintQuickCreate() {
        android.content.SharedPreferences p = getSharedPreferences("zd_hints", MODE_PRIVATE);
        if (p.getBoolean("quick_create_hint", false)) return;
        p.edit().putBoolean("quick_create_hint", true).apply();
        android.widget.Toast.makeText(this, "İpucu: Asistana uzun basarsan hızlı kayıt menüsü açılır.", android.widget.Toast.LENGTH_LONG).show();
    }

    private void showSeasonPicker() {
        final int firstLeagueSeasonYear = 2026;

        int currentYear =
                Calendar.getInstance()
                        .get(
                                Calendar.YEAR
                        );

        int activeYear =
                db.getActiveSeasonYear();

        /*
         * Zeytin Ligi 2026 sezonunda basladi.
         * 2026 oncesi yillari secicide gostermiyoruz; eski kayitlara dokunmuyoruz.
         * Her yeni yil geldiginde gelecek sezon otomatik eklenir:
         * 2026 -> 2027, 2026
         * 2027 -> 2028, 2027, 2026
         */
        int newestSeasonYear =
                Math.max(
                        firstLeagueSeasonYear,
                        currentYear + 1
                );

        int seasonCount =
                newestSeasonYear
                        - firstLeagueSeasonYear
                        + 1;

        String[] seasons =
                new String[seasonCount];

        int checked = -1;

        for (
                int i = 0;
                i < seasons.length;
                i++
        ) {
            int year =
                    newestSeasonYear
                            - i;

            seasons[i] =
                    year
                            + " sezonu";

            if (year == activeYear) {
                checked = i;
            }
        }

        // Eski bir kurulumda aktif sezon 2026 oncesindeyse secicide
        // 2026'yi varsayilan isaretle; kullanici secmeden veriyi degistirme.
        if (checked < 0 && activeYear < firstLeagueSeasonYear) {
            checked =
                    seasons.length - 1;
        }

        final AlertDialog[] holder =
                new AlertDialog[1];

        holder[0] =
                new AlertDialog.Builder(this)
                        .setTitle(
                                "Aktif sezon"
                        )
                        .setSingleChoiceItems(
                                seasons,
                                checked,
                                (dialog, which) -> {
                                    int selected =
                                            newestSeasonYear
                                                    - which;

                                    db.setActiveSeasonYear(
                                            selected
                                    );

                                    if (seasonButton != null) {
                                        seasonButton.setText(
                                                selected
                                                        + " ▾"
                                        );
                                    }

                                    dialog.dismiss();

                                    refreshCurrentSection();
                                }
                        )
                        .setNegativeButton(
                                "Vazgeç",
                                null
                        )
                        .create();

        showDarkDialog(
                holder[0]
        );
    }

    private void showDarkDialog(
            AlertDialog dialog
    ) {
        // Arka plan pencere GÖSTERİLMEDEN verilir: önce varsayılan çerçeveyle açılıp sonra yuvarlak karta
        // dönüşünce pencere boyu değişiyor, "sıçrama" görünüyordu.
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawable(round(CARD, 20, BORDER));
        }
        dialog.setOnShowListener(
                ignored -> {
                    TextView negative =
                            dialog.getButton(
                                    AlertDialog.BUTTON_NEGATIVE
                            );

                    if (negative != null) {
                        negative.setTextColor(
                                GREEN
                        );
                    }
                }
        );

        dialog.show();
    }

    // =========================================================
    // FIREBASE / SOSYAL
    // =========================================================


    private void syncPrivateCloudData() {
        if (firebaseAuth == null
                || privateCloudSyncManager == null) {
            return;
        }

        FirebaseUser user =
                firebaseAuth
                        .getCurrentUser();

        if (user == null
                || TextUtils.isEmpty(
                user.getUid()
        )) {
            return;
        }

        privateCloudSyncManager.sync(
                user.getUid(),
                new PrivateCloudSyncManager.Callback() {

                    @Override
                    public void onComplete() {
                        if (!isFinishing()) {
                            runOnUiThread(
                                    ProducerFeedActivity.this
                                            ::refreshCurrentSection
                            );
                        }
                    }

                    @Override
                    public void onError(
                            Exception error
                    ) {
                        // Çevrimdışı ilk: telefondaki kayıtlar yerinde, yüklenmeyenler sonraki turda gider.
                        android.util.Log.w("ZDSync", "Eşitleme tamamlanamadı", error);
                    }

                    @Override
                    public void onUploaded(int written, int failed, int pending) {
                        if (failed > 0 || pending > 0) {
                            android.util.Log.w("ZDSync", "Yükleme: " + written + " tamam, "
                                    + failed + " hata, " + pending + " bekliyor");
                        }
                    }
                }
        );
    }

    private String currentUserKey() {
        if (TanitimModu.active(this)) return TanitimModu.OWNER;   // tanıtımın kendi ayarları (seçili bahçe vb.)
        try {
            FirebaseUser u =
                    FirebaseAuth
                            .getInstance()
                            .getCurrentUser();

            if (u != null
                    && u.getUid() != null) {

                return u.getUid();
            }

        } catch (Exception ignored) {
        }

        return db == null
                ? "local_user"
                : db.getSetting(
                "user_id",
                "local_user"
        );
    }

    private String currentUserName() {
        if (TanitimModu.active(this)) return TanitimModu.NAME;   // tanıtımda gerçek ad görünmez
        try {
            FirebaseUser u =
                    FirebaseAuth
                            .getInstance()
                            .getCurrentUser();

            if (
                    u != null
                            && !TextUtils.isEmpty(
                            u.getDisplayName()
                    )
            ) {
                return u.getDisplayName()
                        .trim();
            }

        } catch (Exception ignored) {
        }

        return db == null
                ? "Üretici"
                : db.getSetting(
                "user_name",
                "Üretici"
        );
    }

    // =========================================================
    // UI HELPERS
    // =========================================================

    private ScrollView scroll() {
        ScrollView s =
                new ScrollView(this);

        s.setFillViewport(true);

        s.setOverScrollMode(
                View.OVER_SCROLL_NEVER
        );

        s.setBackgroundColor(BG);

        return s;
    }

    private LinearLayout pageBody() {
        LinearLayout b =
                new LinearLayout(this);

        b.setOrientation(
                LinearLayout.VERTICAL
        );

        b.setPadding(
                dp(18),
                dp(16),
                dp(18),
                dp(110)
        );

        return b;
    }


    private View sectionTitleWithAction(
            String title,
            String subtitle,
            String action,
            View.OnClickListener listener
    ) {
        LinearLayout outer =
                new LinearLayout(this);

        outer.setOrientation(
                LinearLayout.VERTICAL
        );

        outer.setPadding(
                0,
                dp(2),
                0,
                dp(18)
        );

        LinearLayout top = row();

        top.addView(
                text(
                        title,
                        30,
                        GREEN_DARK,
                        true
                ),
                new LinearLayout.LayoutParams(
                        0,
                        -2,
                        1
                )
        );

        TextView a =
                text(
                        action,
                        14,
                        BG,
                        true
                );

        a.setGravity(
                Gravity.CENTER
        );

        a.setBackground(
                round(
                        GREEN,
                        22,
                        Color.TRANSPARENT
                )
        );

        a.setOnClickListener(
                listener
        );

        top.addView(
                a,
                new LinearLayout.LayoutParams(
                        dp(122),
                        dp(44)
                )
        );

        outer.addView(top);

        TextView sub =
                text(
                        subtitle,
                        15,
                        MUTED,
                        false
                );

        sub.setPadding(
                0,
                dp(5),
                0,
                0
        );

        outer.addView(sub);

        return outer;
    }





    private LinearLayout verticalCard() {
        LinearLayout c =
                new LinearLayout(this);

        c.setOrientation(
                LinearLayout.VERTICAL
        );

        c.setBackground(
                round(
                        CARD,
                        20,
                        BORDER
                )
        );

        c.setElevation(
                dp(1)
        );

        return c;
    }


    private View emptyCard(
            String title,
            String sub
    ) {
        LinearLayout c =
                verticalCard();

        c.setGravity(
                Gravity.CENTER
        );

        c.setPadding(
                dp(18),
                dp(34),
                dp(18),
                dp(34)
        );

        TextView t =
                text(
                        title,
                        18,
                        TEXT,
                        true
                );

        t.setGravity(
                Gravity.CENTER
        );

        c.addView(t);

        TextView s =
                text(
                        sub,
                        14,
                        MUTED,
                        false
                );

        s.setGravity(
                Gravity.CENTER
        );

        s.setPadding(
                0,
                dp(6),
                0,
                0
        );

        c.addView(s);

        return c;
    }

    private TextView button(
            String label,
            View.OnClickListener l
    ) {
        TextView b =
                text(
                        label,
                        15,
                        BG,
                        true
                );

        b.setGravity(
                Gravity.CENTER
        );

        b.setBackground(
                round(
                        GREEN,
                        24,
                        Color.TRANSPARENT
                )
        );

        b.setOnClickListener(l);

        return b;
    }

    private View padded(
            View v,
            int top
    ) {
        v.setPadding(
                v.getPaddingLeft(),
                dp(top),
                v.getPaddingRight(),
                v.getPaddingBottom()
        );

        return v;
    }


    private LinearLayout row() {
        LinearLayout l =
                new LinearLayout(this);

        l.setOrientation(
                LinearLayout.HORIZONTAL
        );

        l.setGravity(
                Gravity.CENTER_VERTICAL
        );

        return l;
    }

    private TextView text(
            String s,
            int sp,
            int color,
            boolean bold
    ) {
        TextView t =
                new TextView(this);

        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);

        if (bold) {
            t.setTypeface(
                    Typeface.DEFAULT,
                    Typeface.BOLD
            );
        }

        return t;
    }

    private TextView circle(
            String s,
            int sp,
            int bg,
            int fg
    ) {
        TextView t =
                text(
                        s,
                        sp,
                        fg,
                        true
                );

        t.setGravity(
                Gravity.CENTER
        );

        GradientDrawable g =
                new GradientDrawable();

        g.setShape(
                GradientDrawable.OVAL
        );

        g.setColor(bg);

        t.setBackground(g);

        return t;
    }

    private GradientDrawable round(
            int color,
            int radius,
            int stroke
    ) {
        GradientDrawable g =
                new GradientDrawable();

        g.setColor(color);

        g.setCornerRadius(
                dp(radius)
        );

        if (stroke
                != Color.TRANSPARENT) {
            g.setStroke(
                    dp(1),
                    stroke
            );
        }

        return g;
    }

    private int dp(int value) {
        return (int) (
                value
                        * getResources()
                        .getDisplayMetrics()
                        .density
                        + .5f
        );
    }

    private String place(FeedManager.PostItem p) {
        String district = safe(p.district, "");
        return district.isEmpty() ? safe(p.province, "") : district;
    }

    private String relativeTime(
            long millis
    ) {
        if (millis <= 0) {
            return "şimdi";
        }

        long diff =
                Math.max(
                        0,
                        System.currentTimeMillis()
                                - millis
                );

        long min =
                diff
                        / 60000L;

        if (min < 1) {
            return "şimdi";
        }

        if (min < 60) {
            return min
                    + " dk önce";
        }

        long h =
                min
                        / 60;

        if (h < 24) {
            return h
                    + " sa önce";
        }

        if (h < 48) {
            return "dün";
        }

        return new SimpleDateFormat(
                "dd MMM",
                new Locale(
                        "tr",
                        "TR"
                )
        ).format(
                new Date(millis)
        );
    }

    private String initials(
            String name
    ) {
        if (TextUtils.isEmpty(
                name
        )) {
            return "Ü";
        }

        String[] parts =
                name.trim()
                        .split("\\s+");

        String a =
                parts[0]
                        .substring(
                                0,
                                1
                        )
                        .toUpperCase(
                                new Locale(
                                        "tr",
                                        "TR"
                                )
                        );

        if (parts.length > 1) {
            a +=
                    parts[
                            parts.length - 1
                            ]
                            .substring(
                                    0,
                                    1
                            )
                            .toUpperCase(
                                    new Locale(
                                            "tr",
                                            "TR"
                                    )
                            );
        }

        return a;
    }

    private static String safe(
            String s,
            String fallback
    ) {
        return s == null
                || s.trim().isEmpty()
                ? fallback
                : s.trim();
    }

    private String fmtKg(
            double v
    ) {
        NumberFormat nf =
                NumberFormat.getNumberInstance(
                        new Locale(
                                "tr",
                                "TR"
                        )
                );

        nf.setMaximumFractionDigits(1);

        return nf.format(v)
                + " kg";
    }

    private String fmtTl(
            double v
    ) {
        NumberFormat nf =
                NumberFormat.getNumberInstance(
                        new Locale(
                                "tr",
                                "TR"
                        )
                );

        nf.setMaximumFractionDigits(0);

        return nf.format(v)
                + " TL";
    }

    private String fmtPrice(
            double v
    ) {
        NumberFormat nf =
                NumberFormat.getNumberInstance(
                        new Locale(
                                "tr",
                                "TR"
                        )
                );

        nf.setMaximumFractionDigits(2);

        return nf.format(v)
                + " TL/kg";
    }

    private double median(
            List<Double> list
    ) {
        if (list == null
                || list.isEmpty()) {
            return 0;
        }

        int n =
                list.size();

        return n % 2 == 1
                ? list.get(
                n / 2
        )
                : (
                list.get(
                        n / 2 - 1
                )
                        + list.get(
                        n / 2
                )
        )
                / 2.0;
    }

    private String getString(
            Cursor c,
            String col,
            String def
    ) {
        int i =
                c.getColumnIndex(
                        col
                );

        if (i < 0
                || c.isNull(i)) {
            return def;
        }

        String s =
                c.getString(i);

        return s == null
                ? def
                : s;
    }

    private int getInt(
            Cursor c,
            String col
    ) {
        int i =
                c.getColumnIndex(
                        col
                );

        return i < 0
                || c.isNull(i)
                ? 0
                : c.getInt(i);
    }

    private long getLong(
            Cursor c,
            String col
    ) {
        int i =
                c.getColumnIndex(
                        col
                );

        return i < 0
                || c.isNull(i)
                ? 0
                : c.getLong(i);
    }

    private double getDouble(
            Cursor c,
            String col
    ) {
        int i =
                c.getColumnIndex(
                        col
                );

        return i < 0
                || c.isNull(i)
                ? 0
                : c.getDouble(i);
    }

    @Override
    protected void onDestroy() {
        homeWeather=null;
        if (tanecik != null) tanecik.release();
        if (zeytinAssistant != null) {
            zeytinAssistant.destroy();
        }

        super.onDestroy();

        if (reactionManager != null) {
            reactionManager.release();
        }

        if (commentManager != null) {
            commentManager.release();
        }

        if (replyOutbox != null) replyOutbox.close();
        if (cloudRepository != null) cloudRepository.close();
        if (db != null) {
            db.close();
        }
    }
}