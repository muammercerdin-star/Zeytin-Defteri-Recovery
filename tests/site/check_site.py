#!/usr/bin/env python3
"""Statik sitenin sözleşmesi; Java kaynak davranışı bağımsız JVM oracle ile karşılaştırılır."""
import hashlib
from html.parser import HTMLParser
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.parse import parse_qs, unquote, urlsplit
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
TOOLS = ROOT / 'tools/site'
SITE = ROOT / 'site'
spec = importlib.util.spec_from_file_location('build_legal', TOOLS / 'build_legal.py')
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


class Document(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.tags = []
        self.text = []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))
        self.text.append(' ')

    def handle_endtag(self, tag):
        self.text.append(' ')

    def handle_data(self, data):
        self.text.append(data)


def normal(text):
    return ' '.join(text.split())


def resolve_site_file(path_str):
    rel = unquote(path_str.lstrip('/'))
    if not rel:
        return SITE / 'index.html'
    candidate = SITE / rel
    if candidate.is_dir():
        return candidate / 'index.html'
    if candidate.is_file():
        return candidate
    html_candidate = SITE / (rel + '.html')
    if html_candidate.is_file():
        return html_candidate
    return candidate


def extract_css_classes(css_text):
    no_comments = re.sub(r'/\*.*?\*/', '', css_text, flags=re.S)
    selectors = re.sub(r'\{[^{}]*\}', ' ', no_comments)
    return set(re.findall(r'\.([a-zA-Z_-][a-zA-Z0-9_-]*)', selectors))


def check_vitrin_home(home_doc, home_html, config, expected_vitrin_css, expected_vitrin_js):
    assert any(t == 'link' and a.get('href') == expected_vitrin_css for t, a in home_doc.tags), 'güncel /vitrin.css bağlı olmalı'
    scripts = [a for t, a in home_doc.tags if t == 'script']
    assert len(scripts) == 1, scripts
    assert scripts[0].get('src') == expected_vitrin_js, scripts
    assert 'defer' in scripts[0], 'vitrin.js defer ile yüklenmeli'
    assert not re.search(r'<script[^>]*>[^<]+</script>', home_html), 'satır içi script olmamalı'

    h1_count = sum(1 for t, _ in home_doc.tags if t == 'h1')
    assert h1_count == 1, f'Tek h1 bekleniyordu, bulunan: {h1_count}'

    for section_id in ('nasil-calisir', 'karsilastirma', 'guvenlik', 'sss', 'demo-form'):
        assert any(a.get('id') == section_id for _, a in home_doc.tags), ('eksik bölüm kimliği', section_id)

    def count(tag, cls):
        return sum(1 for t, a in home_doc.tags if t == tag and cls in a.get('class', '').split())

    # Vitrin v2 iskeleti + Faz 2 bileşenleri: 4 telemetri, canvas, 3 bento, 4 etkileşimli istasyon, 6 SSS.
    assert count('article', 'tele-node') == 4
    assert count('canvas', 'yield-canvas') == 1
    assert count('article', 'bento-card') == 3
    assert count('li', 'station') == 4
    assert count('button', 'station-btn') == 4
    assert count('div', 'station-panel') == 4
    assert count('path', 'wave-arc') == 6
    assert count('details', 'faq-item') == 6
    assert count('aside', 'farmer-phone') == 1
    assert sum(1 for t, a in home_doc.tags if t == 'span' and 'mark-yes' in a.get('class', '').split()) == 5
    assert sum(1 for t, a in home_doc.tags if t == 'span' and 'mark-no' in a.get('class', '').split()) == 5

    # Yalnız ilk istasyon paneli başlangıçta açık, diğer 3 panel gizli olmalı.
    station_panels = [a for t, a in home_doc.tags if t == 'div' and 'station-panel' in a.get('class', '').split()]
    assert 'hidden' not in station_panels[0]
    assert all('hidden' in p for p in station_panels[1:])
    station_btns = [a for t, a in home_doc.tags if t == 'button' and 'station-btn' in a.get('class', '').split()]
    assert [b.get('aria-selected') for b in station_btns] == ['true', 'false', 'false', 'false']

    form_inputs = [a for t, a in home_doc.tags if t == 'input']
    assert len(form_inputs) == 3, ('demo formunda yalnız 3 alan olmalı', form_inputs)
    assert [a.get('name') for a in form_inputs] == ['ad', 'fabrika', 'telefon']

    visible = normal(''.join(home_doc.text))
    required_phrases = [
        'ZEYTİN DEFTERİ',
        'Yağhane Yönetim Sistemi',
        'SAHADA CANLI · ORTAHAN ZEYTİNYAĞI FABRİKASI',
        'Yağhanenizi Tek Ekrandan Yönetin',
        '15 Dk Canlı Demo',
        'Sistemi İncele',
        'Canlı Telemetri Akışı',
        '01 KANTAR', '890 kg · 15 Çuval | Fiş #1',
        '02 HAVUZ & MALAKSÖR', 'Sıra: Me* Ka***',
        '03 YAĞCI', '184 Litre · Sıkım Tamamlandı',
        '04 PATRON KOKPİTİ', 'Kasa & Stok Güncel',
        'Saha Üstünlükleri',
        'Sıfır Bilgi Şifreleme (Zero-Knowledge)',
        'Sunucu Tarafı', '9f8a...c41e', 'Sizin Ekranınız', 'Örnek Üretici', 'Kasa OK',
        'Verileriniz bulutta dahi şifrelidir; yalnızca sizin cihazınızda çözülür.',
        'Çiftçiye Canlı Sıra & Sesli Uyarı', 'Sıradaki sensin! (14:10)', 'Sesli uyarı aktif',
        '0 TL Ek Donanım Maliyeti', 'Elinizdeki Cihazlar Yeterli',
        '02 HAVUZ', '04 KASA & PATRON',
        '5 büyük tuş ve kilitli birim fiyat',
        'Plaka hafızası, dara takibi ve 58 mm termal fiş',
        'Salon TV sesli anons ve kilit ekranda canlı sıra uyarısı',
        'Sıfır bilgi şifreli kasa ve anlık patron kokpiti',
        'Neden Zeytin Defteri?',
        'Özellik', 'Klasik Masaüstü Sistemler',
        'Donanım Maliyeti', 'Çiftçi Canlı Takip', 'Veri Güvenliği', 'iOS / iPhone Desteği', 'Kurulum Süresi',
        '0 TL Mevcut Cihazlar', 'Cebinde Sesli Uyarı', '15 Dakikada Hazır',
        'Sıradaki sensin', 'TAHMİNİ İŞLENME', '890 kg · 15 çuval', 'Sesli takip açık',
        'Çiftçi Mobil Uygulaması · Canlı Sıra',
        'Sık Sorulan Sorular',
        'Mevcut kantar ve yazıcımızla çalışır mı?',
        'İnternet kesilirse sahadaki iş durur mu?',
        'Yağcının eli yağlıyken tableti kullanması zor olur mu?',
        'Müşteri ve kasa bilgilerimiz nasıl korunuyor?',
        'iPhone veya iPad ile kullanabilir miyiz?',
        'Fiyatlandırma nasıl işliyor?',
        '15 Dakikada Yağhanenizde Canlı Kurulum',
        'Bilgileriniz yalnızca demo planlaması için kullanılır; üçüncü taraflarla paylaşılmaz.',
        'Zeytin Defteri · Alaşehir / Manisa',
    ]
    for phrase in required_phrases:
        assert phrase in visible, ('index.html eksik metin', phrase)

    # Örnek kişi adları yalnız maskeli biçimde (Me* Ka***) yer alabilir.
    assert 'Me* Ka***' in visible

    # Kişisel veri yasağı: gerçek telefon, 11 haneli TCKN veya gerçek plaka olmamalı.
    assert not re.search(r'(?<!\d)(?:\+?90|0)?5\d{9}(?!\d)', visible), 'index.html içinde gerçek cep telefonu bulunmamalı'
    assert not re.search(r'(?<!\d)[1-9]\d{10}(?!\d)', visible), 'index.html içinde TCKN benzeri 11 haneli sayı bulunmamalı'

    # WHATSAPP_PHONE dinamik bağlama denetimi (boş ve dolu iki mod).
    assert 'mailto:' + config['CONTACT_EMAIL'] in home_html
    rendered_wa = build.render({'WHATSAPP_PHONE': '905551234567'})['index.html']
    assert 'https://wa.me/905551234567?text=' in rendered_wa
    assert 'href="tel:+905551234567"' in rendered_wa
    assert '+90 555 123 45 67' in rendered_wa
    assert 'data-whatsapp-phone="905551234567"' in rendered_wa
    assert 'WhatsApp ile Canlı Demo Başlat' in rendered_wa
    assert 'WhatsApp ile Canlı Demo Başlat' not in build.render({'WHATSAPP_PHONE': ''})['index.html']
    if not str(config.get('WHATSAPP_PHONE', '')).strip():
        assert 'Canlı Demo Talebi Gönder' in visible


def test_site():
    subprocess.run(['python3', '-B', str(TOOLS / 'build_legal.py'), '--check'], check=True)
    config = json.loads((TOOLS / 'config.json').read_text(encoding='utf-8'))
    forbidden_ext = ('.py', '.pyc', '.template', '.sh', '.md')
    for path in SITE.rglob('*'):
        assert '__pycache__' not in path.parts, path
        if path.is_file():
            assert path.suffix not in forbidden_ext, ('site/ içinde üretim dışı dosya', path)
            assert path.name != 'config.json', ('site/ içinde config.json olmamalı', path)

    # Execute the real Android-free Java class, rather than trusting the generator's parser.
    source = ROOT / 'app/src/main/java/com/zeytindefteri/app/LegalDocuments.java'
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        oracle = tmp_path / 'SiteLegalOracle.java'
        oracle.write_text('''package com.zeytindefteri.app;
import java.nio.file.*;
public class SiteLegalOracle {
 public static void main(String[] args) throws Exception {
  if (args[0].equals("email")) System.out.print(LegalDocuments.CONTACT_EMAIL);
  else if (args[0].equals("subject")) System.out.print(LegalDocuments.deletionSubject());
  else if (args[0].equals("body")) System.out.print(LegalDocuments.deletionBody());
  else System.out.print(LegalDocuments.fill(Files.readString(Path.of(args[0]))));
 }
}''', encoding='utf-8')
        subprocess.run(
            ['java', '-m', 'jdk.compiler/com.sun.tools.javac.Main', '-encoding', 'UTF-8', '-d', str(tmp_path), str(source), str(oracle)],
            check=True,
        )

        def java(arg):
            return subprocess.check_output(['java', '-cp', str(tmp_path), 'com.zeytindefteri.app.SiteLegalOracle', str(arg)]).decode()

        assert config['CONTACT_EMAIL'] == java('email'), 'E-posta uygulamayla farklı'
        for filename, raw in [('gizlilik.html', 'legal_privacy.txt'), ('kvkk.html', 'legal_kvkk.txt'), ('kosullar.html', 'legal_terms.txt')]:
            filled = java(build.RAW / raw)
            assert filled == build.fill((build.RAW / raw).read_text(encoding='utf-8'), build.constants()), 'fill() Java ile farklı'
            doc = Document((SITE / filename).read_text(encoding='utf-8'))
            visible = normal(''.join(doc.text))
            for paragraph in filled.strip().split('\n\n'):
                clean = re.sub(r'(?m)^(# |- )', '', paragraph)
                assert normal(clean) in visible, (filename, clean)
            assert '{{' not in visible

        deletion = Document((SITE / 'hesap-silme.html').read_text(encoding='utf-8'))
        mailtos = [a['href'] for tag, a in deletion.tags if tag == 'a' and a.get('href', '').startswith('mailto:') and '?' in a['href']]
        assert len(mailtos) == 1
        url = urlsplit(mailtos[0])
        query = parse_qs(url.query, keep_blank_values=True)
        assert unquote(url.path) == java('email')
        assert query == {'subject': [java('subject')], 'body': [java('body')]}, 'Silme mailto Java ile farklı'
        retention = re.search(r'(?ms)^# \d+\. Saklama ve silme\n(.*?)(?=^# \d+\.)', java(build.RAW / 'legal_privacy.txt'))[1]
        assert normal(re.sub(r'(?m)^- ', '', retention)) in normal(''.join(deletion.text))

    docs = {p.relative_to(SITE).as_posix(): Document(p.read_text(encoding='utf-8')) for p in SITE.rglob('*.html')}
    assert len(docs) == 10, sorted(docs)

    redirects = {}
    redirects_path = SITE / '_redirects'
    if redirects_path.is_file():
        for raw_line in redirects_path.read_text(encoding='utf-8').splitlines():
            line = raw_line.strip()
            if not line or line.startswith('#'):
                continue
            parts = line.split()
            assert len(parts) >= 2, raw_line
            redirects[parts[0]] = parts[1]
    assert '/tezgah' not in redirects and '/tezgah/' not in redirects, 'W3 /tezgah geçici 302 yönlendirmesi kaldırılmalı'
    assert redirects.get('/style.css') == '/site.css', 'Eski /style.css yolu /site.css hedefine yönlenmeli'
    assert not (SITE / 'style.css').exists(), 'Kullanılmayan eski style.css kaldırılmalı'

    base = config['SITE_URL'].rstrip('/')
    web = config['WEB_URL'].rstrip('/')
    wa_phone = str(config.get('WHATSAPP_PHONE', '')).strip()
    play_allowed = ('index.html', 'isletmeler.html', 'tezgah/index.html')
    web_allowed = ('index.html', 'isletmeler.html', 'tezgah/index.html')

    for filename, doc in docs.items():
        raw_html = (SITE / filename).read_text(encoding='utf-8')
        assert any(t == 'html' and a.get('lang') == 'tr' for t, a in doc.tags), filename
        assert any(t == 'title' for t, a in doc.tags), filename
        assert any(
            t == 'meta'
            and a.get('name') == 'viewport'
            and a.get('content') == 'width=device-width, initial-scale=1'
            for t, a in doc.tags
        ), (filename, 'viewport meta eksik')
        for key, value in [('name', 'description'), ('property', 'og:title'), ('property', 'og:description')]:
            assert any(t == 'meta' and a.get(key) == value and a.get('content', '').strip() for t, a in doc.tags), (filename, value)
        assert any(t == 'meta' and a.get('property') == 'og:image:width' and a.get('content') == '1200' for t, a in doc.tags), (filename, 'og:image:width eksik')
        assert any(t == 'meta' and a.get('property') == 'og:image:height' and a.get('content') == '630' for t, a in doc.tags), (filename, 'og:image:height eksik')
        if filename == '404.html':
            assert any(t == 'meta' and a.get('name') == 'robots' and a.get('content') == 'noindex' for t, a in doc.tags), '404.html noindex eksik'
            assert not any(t == 'link' and a.get('rel') == 'canonical' for t, a in doc.tags), '404.html canonical olmamalı'
        else:
            expected_canonical = base + build.clean_url(filename)
            assert any(t == 'link' and a.get('rel') == 'canonical' and a.get('href') == expected_canonical for t, a in doc.tags), (filename, expected_canonical)
        assert re.search(r'<title>[^<]+</title>', raw_html)
        if filename == 'index.html':
            assert not any(t in ('iframe', 'style') for t, _ in doc.tags), filename
        else:
            assert not any(t in ('script', 'iframe', 'form', 'style') for t, _ in doc.tags), filename
        for tag, attrs in doc.tags:
            assert 'style' not in attrs and not any(k.startswith('on') for k in attrs)
            if tag == 'img':
                assert 'alt' in attrs
            for attribute in ('href', 'src', 'srcset', 'action', 'poster', 'data'):
                if attribute not in attrs:
                    continue
                address = attrs[attribute]
                if tag == 'link' and attrs.get('rel') == 'canonical':
                    assert address.startswith(base + '/'), (filename, address)
                    continue
                parsed = urlsplit(address)
                if parsed.scheme in ('mailto', 'tel'):
                    continue
                if address == web:
                    assert filename in web_allowed, (filename, address)
                    continue
                if address in (config['SIRA_URL'] + '/yaghane/', config['SIRA_URL'] + '/bul/'):
                    assert filename == 'isletmeler.html', (filename, address)
                    continue
                if address == config['SIRA_URL'] + '/yaghane/ofis':
                    assert filename == 'yaghane/index.html', (filename, address)
                    continue
                if wa_phone and address.startswith('https://wa.me/' + wa_phone + '?text='):
                    assert filename in ('index.html', 'yaghane/index.html'), (filename, address)
                    continue
                if address == config['PLAY_URL']:
                    assert filename in play_allowed, (filename, address)
                    continue
                assert not parsed.scheme and not parsed.netloc, (filename, address)
                assert address.startswith('/') or address.startswith('#'), (filename, 'slashsız göreceli bağ', address)
                resolved = redirects.get(parsed.path, address) if parsed.path in redirects else address
                resolved_parsed = urlsplit(resolved)
                target = resolve_site_file(resolved_parsed.path) if resolved_parsed.path else SITE / filename
                assert target.is_file(), (filename, address, target)
                fragment = parsed.fragment or resolved_parsed.fragment
                if fragment:
                    target_rel = target.relative_to(SITE).as_posix()
                    target_doc = docs.get(target_rel)
                    assert target_doc and any(a.get('id') == fragment for _, a in target_doc.tags), (address, resolved)
        if filename not in play_allowed:
            assert not re.search(r"play\.google\.com", raw_html, re.I), filename

    # site.css denetimi (alt sayfalar ve yasal sayfalar)
    site_css = (SITE / 'site.css').read_text(encoding='utf-8')
    assert '@import' not in site_css and not re.search(r'url\s*\(', site_css, re.I), 'site.css'
    assert ':focus-visible' in site_css and '@media' in site_css, 'site.css'
    css_hash = hashlib.sha256((SITE / 'site.css').read_bytes()).hexdigest()[:8]
    expected_site_css = f'/site.css?v={css_hash}'
    for token in ('#0F1F2A', '#6CC04A', '#EEF2EC', 'min-height: 44px', 'z-index: 40', 'overflow-wrap: break-word'):
        assert token in site_css, token
    site_defined = extract_css_classes(site_css)

    # vitrin.css ve vitrin.js denetimi (ana sayfa B2B vitrin)
    vitrin_css = (SITE / 'vitrin.css').read_text(encoding='utf-8')
    assert '@import' not in vitrin_css and not re.search(r'url\s*\(', vitrin_css, re.I), 'vitrin.css'
    assert ':focus-visible' in vitrin_css and '@media' in vitrin_css, 'vitrin.css'
    required_vars = (
        '--color-bg: #0A1D1F',
        '--color-card: #0F2629',
        '--color-card-2: #132E32',
        '--color-lime: #78D64B',
        '--color-gold: #D4A017',
        '--color-text-body:',
        '--color-text-muted:',
        '--color-danger:',
    )
    assert '@font-face' not in vitrin_css, 'vitrin.css harici/gömülü font yüklememeli'
    for token in required_vars:
        assert token in vitrin_css, ('vitrin.css eksik değişken', token)
    vitrin_css_hash = hashlib.sha256((SITE / 'vitrin.css').read_bytes()).hexdigest()[:8]
    expected_vitrin_css = f'/vitrin.css?v={vitrin_css_hash}'
    vitrin_js_hash = hashlib.sha256((SITE / 'vitrin.js').read_bytes()).hexdigest()[:8]
    expected_vitrin_js = f'/vitrin.js?v={vitrin_js_hash}'
    vitrin_defined = extract_css_classes(vitrin_css)
    vitrin_js_src = (SITE / 'vitrin.js').read_text(encoding='utf-8')
    assert 'IntersectionObserver' in vitrin_js_src, 'vitrin.js ekran dışı animasyonları IntersectionObserver ile duraklatmalı'
    assert 'prefers-reduced-motion: reduce' in vitrin_js_src, 'vitrin.js prefers-reduced-motion desteğine sahip olmalı'
    assert 'prefers-reduced-motion: reduce' in vitrin_css, 'vitrin.css prefers-reduced-motion kuralına sahip olmalı'
    assert 'innerHTML' not in vitrin_js_src, 'vitrin.js innerHTML kullanmamalı'
    vitrin_js_classes = {
        'form-feedback-ok',
        'form-feedback-err',
        'feedback-actions',
        'btn-sm',
        'is-paused',
        'is-active',
        'is-sending',
        'is-pulsing',
        'is-decrypting',
        'is-entering',
    }
    for cls in vitrin_js_classes:
        assert cls in vitrin_js_src, ('vitrin.js sınıfı eksik', cls)

    common_hrefs = (
        '/',
        '/yaghane/',
        '/tezgah/',
        '/isletmeler',
        '/katalog/yaghane-katalog.pdf',
        '/gizlilik',
        '/kvkk',
        '/kosullar',
        '/hesap-silme',
        '/iletisim',
    )
    site_used = set()
    for filename, doc in docs.items():
        page_hrefs = {a.get('href') for t, a in doc.tags if t == 'a' and a.get('href')}
        for req_href in common_hrefs:
            assert req_href in page_hrefs, (filename, 'ortak bağlantı eksik', req_href)
        page_classes = {cls for _, attrs in doc.tags for cls in attrs.get('class', '').split()}
        if filename == 'index.html':
            missing_home = sorted(page_classes - vitrin_defined)
            assert not missing_home, ('index.html tanımsız CSS sınıfı', missing_home)
            unused_home = sorted(vitrin_defined - (page_classes | vitrin_js_classes))
            assert not unused_home, ('vitrin.css kullanılmayan sınıf', unused_home)
        else:
            assert any(t == 'link' and a.get('href') == expected_site_css for t, a in doc.tags), (filename, 'güncel /site.css bağlı olmalı')
            site_used |= page_classes
            missing_classes = sorted(page_classes - site_defined)
            assert not missing_classes, (filename, 'tanımsız CSS sınıfı', missing_classes)

    unused_site = sorted(site_defined - site_used)
    assert not unused_site, ('site.css kullanılmayan ölü sınıf', unused_site)

    home_doc = docs['index.html']
    home_html = (SITE / 'index.html').read_text(encoding='utf-8')
    check_vitrin_home(home_doc, home_html, config, expected_vitrin_css, expected_vitrin_js)

    # W2: /yaghane Yağ Fabrikası alt sayfası ve katalog PDF doğrulaması
    yag_doc = docs['yaghane/index.html']
    yag_hrefs = {a.get('href') for t, a in yag_doc.tags if t == 'a' and a.get('href')}
    for req_href in ('/#guvenlik', config['SIRA_URL'] + '/yaghane/ofis'):
        assert req_href in yag_hrefs, ('yaghane/index.html eksik bağlantı', req_href)
    assert any(t == 'a' and a.get('href') == '/yaghane/' and a.get('aria-current') == 'page' for t, a in yag_doc.tags)
    assert sum(1 for t, a in yag_doc.tags if t == 'li' and 'mini-badge' in a.get('class', '').split()) == 6
    assert sum(1 for t, a in yag_doc.tags if t == 'article' and 'flow-card' in a.get('class', '').split()) == 4
    assert sum(1 for t, a in yag_doc.tags if t == 'span' and 'flow-num' in a.get('class', '').split()) == 4
    assert sum(1 for t, a in yag_doc.tags if t == 'article' and 'diff-card' in a.get('class', '').split()) == 4
    assert sum(1 for t, a in yag_doc.tags if t == 'span' and 'diff-num' in a.get('class', '').split()) == 4

    # W3: /tezgah Tüccar & Alım alt sayfası doğrulaması
    tez_doc = docs['tezgah/index.html']
    tez_hrefs = {a.get('href') for t, a in tez_doc.tags if t == 'a' and a.get('href')}
    for req_href in ('/#guvenlik', web, config['PLAY_URL']):
        assert req_href in tez_hrefs, ('tezgah/index.html eksik bağlantı', req_href)
    assert any(t == 'a' and a.get('href') == '/tezgah/' and a.get('aria-current') == 'page' for t, a in tez_doc.tags)
    assert sum(1 for t, a in tez_doc.tags if t == 'li' and 'mini-badge' in a.get('class', '').split()) == 6
    assert sum(1 for t, a in tez_doc.tags if t == 'article' and 'flow-card' in a.get('class', '').split()) == 4
    assert sum(1 for t, a in tez_doc.tags if t == 'span' and 'flow-num' in a.get('class', '').split()) == 4
    assert sum(1 for t, a in tez_doc.tags if t == 'li' and 'step-card' in a.get('class', '').split()) == 3
    assert sum(1 for t, a in tez_doc.tags if t == 'span' and 'step-num' in a.get('class', '').split()) == 3
    assert sum(1 for t, a in tez_doc.tags if t == 'article' and 'diff-card' in a.get('class', '').split()) == 4
    assert sum(1 for t, a in tez_doc.tags if t == 'span' and 'diff-num' in a.get('class', '').split()) == 4
    assert any(a.get('id') == 'nasil' for _, a in tez_doc.tags)
    assert any(a.get('id') == 'guvenlik' for _, a in tez_doc.tags)

    # İşletmeler ve Güvenlik Mimarisi sayfası doğrulaması
    biz_doc = docs['isletmeler.html']
    biz_hrefs = {a.get('href') for t, a in biz_doc.tags if t == 'a' and a.get('href')}
    for req_href in (web, config['PLAY_URL'], config['SIRA_URL'] + '/yaghane/', config['SIRA_URL'] + '/bul/'):
        assert req_href in biz_hrefs, ('isletmeler.html eksik bağlantı', req_href)
    for req_id in ('tezgah', 'yaghane', 'nasil', 'guvenlik'):
        assert any(a.get('id') == req_id for _, a in biz_doc.tags), ('isletmeler.html eksik çapa', req_id)
    assert sum(1 for t, a in biz_doc.tags if t == 'article' and 'flow-card' in a.get('class', '').split()) == 4
    assert sum(1 for t, a in biz_doc.tags if t == 'li' and 'step-card' in a.get('class', '').split()) == 3
    assert sum(1 for t, a in biz_doc.tags if t == 'article' and 'diff-card' in a.get('class', '').split()) == 4

    katalog = SITE / 'katalog/yaghane-katalog.pdf'
    assert katalog.is_file() and katalog.read_bytes().startswith(b'%PDF-'), 'katalog PDF eksik veya geçersiz'
    assert katalog.stat().st_size <= 1_500_000, katalog.stat().st_size

    headers = (SITE / '_headers').read_text(encoding='utf-8')
    required_headers = (
        "Content-Security-Policy: default-src 'self'",
        "script-src 'self'",
        "img-src 'self' data:",
        "style-src 'self'",
        "frame-ancestors 'none'",
        'Referrer-Policy: no-referrer',
        'X-Content-Type-Options: nosniff',
        'camera=()',
        'microphone=()',
        'geolocation=()',
        '/site.css',
        '/vitrin.css',
        '/vitrin.js',
        'Cache-Control: public, max-age=0, must-revalidate',
    )
    for policy in required_headers:
        assert policy in headers, policy

    size = sum(
        p.stat().st_size
        for p in SITE.rglob('*')
        if p.is_file() and '__pycache__' not in p.parts and 'katalog' not in p.parts
    )
    assert size < 320_000, size

    sitemap = ET.parse(SITE / 'sitemap.xml')
    sitemap_locs = [loc.text for loc in sitemap.findall('.//{*}loc')]
    assert len(sitemap_locs) == 9, sitemap_locs
    expected_sitemap = {
        base + '/',
        base + '/yaghane/',
        base + '/tezgah/',
        base + '/isletmeler',
        base + '/gizlilik',
        base + '/kvkk',
        base + '/kosullar',
        base + '/hesap-silme',
        base + '/iletisim',
    }
    assert set(sitemap_locs) == expected_sitemap, sitemap_locs
    for loc_text in sitemap_locs:
        assert not loc_text.endswith('.html'), loc_text
        assert resolve_site_file(urlsplit(loc_text).path).is_file(), loc_text
    assert 'Sitemap: ' + config['SITE_URL'].rstrip('/') + '/sitemap.xml' in (SITE / 'robots.txt').read_text(encoding='utf-8')

    vector = ET.parse(ROOT / 'app/src/main/res/drawable/ic_olive_logo.xml').getroot()
    svg = ET.parse(SITE / 'favicon.svg').getroot()
    ns = '{http://schemas.android.com/apk/res/android}'
    assert [(p.get(ns + 'pathData'), p.get(ns + 'fillColor')) for p in vector] == [(p.get('d'), p.get('fill')) for p in svg]
    print(f'PASS: {len(docs)} HTML, B2B vitrin + dinamik WHATSAPP_PHONE, Java fill/mailto, CSP, SVG, PDF; site {size:,} bayt (+ katalog {katalog.stat().st_size:,} bayt)')


if __name__ == '__main__':
    test_site()
