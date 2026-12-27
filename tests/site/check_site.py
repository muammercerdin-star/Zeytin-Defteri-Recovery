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


def check_screens(doc, question_count):
    images = [a for t, a in doc.tags if t == 'img']
    sources = [a for t, a in doc.tags if t == 'source']
    names = ['televizyon', 'ciftci', 'sira', 'teslim', 'kasa', 'patron']
    assert [a['src'] for a in images] == [f'/assets/fabrika/{name}.webp' for name in names]
    assert [a['srcset'] for a in sources] == [f'/assets/fabrika/{name}-dar.webp' for name in names[2:5]]
    for i, attrs in enumerate(images):
        assert attrs['alt'].strip()
        assert attrs.get('loading', 'eager') == ('eager' if i < 2 else 'lazy')
    for attrs in images + sources:
        file = SITE / (attrs.get('src') or attrs['srcset']).lstrip('/')
        assert file.stat().st_size <= 150_000
        assert file.read_bytes()[8:12] == b'WEBP'
        assert int(attrs['width']) > 0 and int(attrs['height']) > 0
    visible = ''.join(doc.text)
    assert visible.count('Programdan gerçek görüntü, bilgiler örnek') == len(names)
    assert 'Telefonun kilitliyken' not in visible
    assert sum(t == 'details' for t, _ in doc.tags) == question_count + 1  # Mobil menü
    assert sum(t == 'summary' for t, _ in doc.tags) == question_count + 1


def check_ana_home(home_doc, home_html, config, expected_ana_css, expected_ana_js):
    """VİTRİN-1 ana sayfası: yeni vitrin metni, CSP uyumu, taşınan demo formu ve WHATSAPP_PHONE."""
    assert any(t == 'link' and a.get('rel') == 'stylesheet' and a.get('href') == expected_ana_css for t, a in home_doc.tags), 'güncel /ana.css bağlı olmalı'
    stylesheets = [a for t, a in home_doc.tags if t == 'link' and a.get('rel') == 'stylesheet']
    assert len(stylesheets) == 1, stylesheets
    scripts = [a for t, a in home_doc.tags if t == 'script']
    assert len(scripts) == 1, scripts
    assert scripts[0].get('src') == expected_ana_js, scripts
    assert 'defer' in scripts[0], 'ana.js defer ile yüklenmeli'
    assert not re.search(r'<script[^>]*>[^<]+</script>', home_html), 'satır içi script olmamalı'
    assert '<style' not in home_html and 'style=' not in home_html, 'satır içi stil olmamalı (CSP)'
    assert 'data:' not in home_html, 'ana sayfada data: kaynağı olmamalı'
    preloads = [a for t, a in home_doc.tags if t == 'link' and a.get('rel') == 'preload']
    for a in preloads:
        assert a.get('as') == 'font' and re.fullmatch(r'/fonts/[a-z0-9-]+\.woff2', a.get('href', '')), a
        assert (SITE / a['href'].lstrip('/')).is_file(), a
    assert not any(t == 'meta' and a.get('name') == 'claude:search' for t, a in home_doc.tags), 'claude:search etiketi olmamalı'
    assert 'claude:search' not in home_html
    og_types = [a for t, a in home_doc.tags if t == 'meta' and a.get('property') == 'og:type']
    assert len(og_types) == 1, og_types
    assert any(t == 'meta' and a.get('property') == 'og:image' and a.get('content') == config['SITE_URL'].rstrip('/') + '/og.png' for t, a in home_doc.tags)
    assert any(t == 'link' and a.get('rel') == 'icon' and a.get('href') == '/favicon.svg' for t, a in home_doc.tags)

    h1_count = sum(1 for t, _ in home_doc.tags if t == 'h1')
    assert h1_count == 1, f'Tek h1 bekleniyordu, bulunan: {h1_count}'

    # Diğer sayfalardaki /#guvenlik ve sayfa içi #demo-form bağlantıları bu kimliklere iner.
    for section_id in ('icerik', 'guvenlik', 'iletisim', 'demo-form'):
        ids = [a for _, a in home_doc.tags if a.get('id') == section_id]
        assert len(ids) == 1, ('bölüm kimliği tam bir kez olmalı', section_id, len(ids))
    guvenlik = next(a for t, a in home_doc.tags if a.get('id') == 'guvenlik')
    assert 'patron' in guvenlik.get('class', '').split(), 'guvenlik kimliği şifreleme cümlesinin bölümünde olmalı'
    # Sıra: önce WhatsApp/e-posta düğmesi, sonra form; form #iletisim bölümünün içinde.
    i_iletisim = home_html.index('id="iletisim"')
    i_dugme = home_html.index('class="dugme"', i_iletisim)
    i_form = home_html.index('id="demo-form"')
    i_ciftci = home_html.index('class="ciftci"')
    assert i_iletisim < i_dugme < i_form < i_ciftci, 'form #iletisim içinde, düğmenin altında olmalı'

    assert sum(t == 'section' and 'bol' in a.get('class', '').split() for t, a in home_doc.tags) == 5
    check_screens(home_doc, 4)

    # Demo formu: alan adları ve sıra aynen; her alanın görünür etiketi var.
    forms = [a for t, a in home_doc.tags if t == 'form']
    assert len(forms) == 1 and forms[0].get('id') == 'demo-talep-form', forms
    assert 'novalidate' in forms[0] and 'action' not in forms[0], forms[0]
    assert forms[0].get('data-contact-email') == config['CONTACT_EMAIL']
    form_inputs = [a for t, a in home_doc.tags if t == 'input']
    assert len(form_inputs) == 3, ('demo formunda yalnız 3 alan olmalı', form_inputs)
    assert [a.get('name') for a in form_inputs] == ['ad', 'fabrika', 'telefon']
    assert [a.get('id') for a in form_inputs] == ['demo-ad', 'demo-fabrika', 'demo-telefon']
    assert all('required' in a for a in form_inputs)
    for field in form_inputs:
        error_id = field["id"] + "-hata"
        assert field.get("aria-describedby") == error_id
        assert any(a.get("id") == error_id and a.get("class") == "hata" for _, a in home_doc.tags)
    labels = [a for t, a in home_doc.tags if t == 'label']
    assert [a.get('for') for a in labels] == ['demo-ad', 'demo-fabrika', 'demo-telefon']
    assert all('sr-only' not in a.get('class', '') for a in labels), 'etiketler görünür olmalı'
    form_block = home_html[home_html.index('<form'):home_html.index('</form>')]
    assert 'href="/kvkk"' in form_block, 'Gönder düğmesinin yanında /kvkk bağlantısı olmalı'
    assert any(t == 'div' and a.get('id') == 'demo-geri-bildirim' and a.get('role') == 'status' for t, a in home_doc.tags)

    visible = normal(''.join(home_doc.text))
    required_phrases = [
        '“Sıram ne zaman?” telefonları bitsin.',
        'Yağ fabrikasının sırası duvardaki televizyonda ve çiftçinin cebinde.',
        'Fabrikada bir gün', 'Tart ve sık', 'Yağı teslim et', 'Kasaya bak',
        'Patronun telefonunda günün özeti',
        'Müşteri adları, plakalar ve kasa fabrika anahtarıyla şifrelenir.',
        'Kilolar sunucuda şifresiz durur.',
        'İlk gün yalnız sıra ve televizyon.',
        'Yaz, fabrikanda gösterelim.',
        'Bilgilerini yaz, mesajını hazırlayalım',
        'Adın soyadın', 'Fabrikanın adı / ilçesi', 'Cep telefonun',
        'Mesajı hazırla',
        'KVKK Aydınlatma Metni',
        'Bilgilerin yalnızca demo planlaması için kullanılır; üçüncü taraflarla paylaşılmaz.',
        'Çiftçi misin?', 'Sıranı bul',
        'Zeytin Defteri, Alaşehir / Manisa',
    ]
    for phrase in required_phrases:
        assert phrase in visible, ('index.html eksik metin', phrase)
    for banned in ('İstersen numaranı bırak', 'biz arayalım', 'Sahada canlı', 'Ortahan', 'Yağhanenizi Tek Ekrandan Yönetin'):
        assert banned not in visible, ('index.html olmaması gereken metin', banned)
    assert not re.search(r'\[[^\]]{0,60}\]', visible), 'köşeli parantezli boş yer kalmamalı'
    assert '{{' not in home_html

    # Kişisel veri yasağı: gerçek telefon, 11 haneli TCKN veya gerçek plaka olmamalı.
    assert not re.search(r'(?<!\d)(?:\+?90|0)?5\d{9}(?!\d)', visible), 'index.html içinde gerçek cep telefonu bulunmamalı'
    assert not re.search(r'(?<!\d)[1-9]\d{10}(?!\d)', visible), 'index.html içinde TCKN benzeri 11 haneli sayı bulunmamalı'

    # WHATSAPP_PHONE yalnız config'ten gelir (boş ve dolu iki mod).
    assert 'mailto:' + config['CONTACT_EMAIL'] in home_html
    rendered_wa = build.render({'WHATSAPP_PHONE': '905551234567'})['index.html']
    wa_doc = Document(rendered_wa)
    wa_visible = normal(''.join(wa_doc.text))
    wa_buttons = [a for t, a in wa_doc.tags if t == 'a' and a.get('class') == 'dugme']
    assert len(wa_buttons) == 2 and all(a['href'].startswith('https://wa.me/905551234567?text=') for a in wa_buttons), wa_buttons
    assert 'data-whatsapp-phone="905551234567"' in rendered_wa
    assert "WhatsApp'tan yaz" in wa_visible and 'Fabrikam için yaz' not in wa_visible
    assert "Mesaj, sen WhatsApp'ta ya da e-postada Gönder'e basınca bize ulaşır." in wa_visible
    rendered_mail = build.render({'WHATSAPP_PHONE': ''})['index.html']
    mail_doc = Document(rendered_mail)
    mail_visible = normal(''.join(mail_doc.text))
    mail_buttons = [a for t, a in mail_doc.tags if t == 'a' and a.get('class') == 'dugme']
    assert len(mail_buttons) == 2 and all(a['href'].startswith('mailto:' + config['CONTACT_EMAIL'] + '?subject=') for a in mail_buttons), mail_buttons
    assert 'wa.me' not in rendered_mail and 'WhatsApp' not in mail_visible, 'numara yokken WhatsApp anılmamalı'
    assert 'data-whatsapp-phone=""' in rendered_mail
    assert "Mesaj, sen e-postada Gönder'e basınca bize ulaşır." in mail_visible
    if not str(config.get('WHATSAPP_PHONE', '')).strip():
        assert 'Fabrikam için yaz' in visible and 'WhatsApp' not in visible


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
    shared_urls = (web, config['SIRA_URL'] + '/bul/', config['SIRA_URL'] + '/yaghane/ofis')

    for filename, doc in docs.items():
        raw_html = (SITE / filename).read_text(encoding='utf-8')
        assert not re.search(r'biz\s+okuyamayız', raw_html, re.I), (filename, 'eski şifreleme ifadesi')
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
                if address in shared_urls:
                    assert tag == 'a' and attribute == 'href', (filename, address)
                    continue
                if address == config['SIRA_URL'] + '/kvkk':
                    assert filename == 'isletmeler.html' and tag == 'a' and attribute == 'href'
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
    for token in ('#11212E', '#6BC049', '#EEF0ED', 'min-height: 44px', 'overflow-wrap: break-word'):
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

    # ana.css, ana.js ve yazı tipleri (VİTRİN-1 ana sayfa)
    ana_css = (SITE / 'ana.css').read_text(encoding='utf-8')
    assert '@import' not in ana_css, 'ana.css @import kullanmamalı'
    assert ':focus-visible' in ana_css and '@media' in ana_css, 'ana.css'
    assert re.search(r'prefers-reduced-motion:\s*reduce', ana_css), 'ana.css prefers-reduced-motion kuralına sahip olmalı'
    # Yazı tipi yasağı: dış adres ya da data: ile gömülü yazı tipi yok; yalnız sitenin kendi .woff2 dosyaları.
    assert 'data:' not in ana_css and not re.search(r'https?:', ana_css), 'ana.css dış ya da gömülü kaynak kullanmamalı'
    css_urls = re.findall(r'url\s*\(\s*([^)]*?)\s*\)', ana_css, re.I)
    assert css_urls, 'ana.css yazı tiplerini yerel dosyadan yüklemeli'
    for css_url in css_urls:
        assert re.fullmatch(r'/fonts/[a-z0-9-]+\.woff2', css_url), ('ana.css yalnız /fonts/*.woff2 yükleyebilir', css_url)
        font_file = SITE / css_url.lstrip('/')
        assert font_file.is_file() and font_file.read_bytes()[:4] == b'wOF2', ('geçersiz woff2', css_url)
    assert ana_css.count('@font-face') == len(css_urls) == 2, 'iki Archivo yazı tipi bekleniyordu'
    font_files = sorted(p.name for p in (SITE / 'fonts').iterdir())
    assert font_files == sorted(u.rsplit('/', 1)[1] for u in css_urls), ('fonts/ içinde kullanılmayan dosya', font_files)
    font_size = sum(p.stat().st_size for p in (SITE / 'fonts').iterdir())
    assert font_size <= 190_000, font_size
    # Dokunma hedefi ve okunur yazı: form alanları ve düğmeler en az 44 px, yazı en az 16 px.
    for selector, rules in re.findall(r'([^{}]+)\{([^{}]*)\}', ana_css):
        sel = selector.strip()
        if sel in ('.demo-form input', '.dugme', '.gonder a', '.form-geri .eylem a,.form-geri .eylem button'):
            height = re.search(r'min-height:(\d+)px', rules)
            assert height and int(height[1]) >= 44, (sel, 'min-height < 44px')
            size_px = re.search(r'font-size:(\d+)px', rules)
            assert size_px and int(size_px[1]) >= 16, (sel, 'font-size < 16px')
    ana_css_hash = hashlib.sha256((SITE / 'ana.css').read_bytes()).hexdigest()[:8]
    expected_ana_css = f'/ana.css?v={ana_css_hash}'
    ana_js_hash = hashlib.sha256((SITE / 'ana.js').read_bytes()).hexdigest()[:8]
    expected_ana_js = f'/ana.js?v={ana_js_hash}'
    assert "z-index:40" in ana_css
    ana_defined = extract_css_classes(ana_css)
    ana_js_src = (SITE / 'ana.js').read_text(encoding='utf-8')
    assert 'innerHTML' not in ana_js_src and 'eval(' not in ana_js_src, 'ana.js innerHTML/eval kullanmamalı'
    assert 'fetch(' not in ana_js_src and 'XMLHttpRequest' not in ana_js_src, 'demo formu sunucuya veri göndermemeli'
    ana_js_classes = {'eylem'}
    for cls in ana_js_classes:
        assert cls in ana_js_src, ('ana.js sınıfı eksik', cls)

    common_hrefs = (
        '/',
        '/yaghane/',
        '/tezgah/',
        '/isletmeler',
        '/isletmeler#guvenlik', *shared_urls,
        '/gizlilik',
        '/kvkk',
        '/kosullar',
        '/hesap-silme',
        '/iletisim',
    )
    site_used = set()
    for filename, doc in docs.items():
        menus = re.findall(r'<nav[^>]*>(.*?)</nav>', (SITE / filename).read_text(), re.S)
        labels = [re.findall(r'<a [^>]*>([^<]+)</a>', menu) for menu in menus]
        top = ['Yağ fabrikası', 'Tezgâh', 'Fabrika girişi', 'Sıranı bul']
        assert labels == [top, top,
                          ['Yağ fabrikası', 'Tezgâh', 'İşletmeler', 'Güvenlik', 'Fabrika girişi', 'Tezgâh web', 'Sıranı bul'],
                          ['Gizlilik', 'KVKK', 'Kullanım koşulları', 'Hesap silme', 'İletişim']], filename
        page_hrefs = {a.get('href') for t, a in doc.tags if t == 'a' and a.get('href')}
        for req_href in common_hrefs:
            assert req_href in page_hrefs, (filename, 'ortak bağlantı eksik', req_href)
        page_classes = {cls for _, attrs in doc.tags for cls in attrs.get('class', '').split()}
        if filename == 'index.html':
            missing_home = sorted(page_classes - ana_defined)
            assert not missing_home, ('index.html tanımsız CSS sınıfı', missing_home)
            unused_home = sorted(ana_defined - (page_classes | ana_js_classes))
            assert not unused_home, ('ana.css kullanılmayan sınıf', unused_home)
        else:
            assert any(t == 'link' and a.get('href') == expected_site_css for t, a in doc.tags), (filename, 'güncel /site.css bağlı olmalı')
            assert any(t == 'link' and a.get('href') == expected_ana_css for t, a in doc.tags)
            site_used |= page_classes
            missing_classes = sorted(page_classes - site_defined - ana_defined)
            assert not missing_classes, (filename, 'tanımsız CSS sınıfı', missing_classes)

    unused_site = sorted(site_defined - site_used)
    assert not unused_site, ('site.css kullanılmayan ölü sınıf', unused_site)

    home_doc = docs['index.html']
    home_html = (SITE / 'index.html').read_text(encoding='utf-8')
    check_ana_home(home_doc, home_html, config, expected_ana_css, expected_ana_js)

    # W2: /yaghane Yağ Fabrikası alt sayfası doğrulaması
    yag_doc = docs['yaghane/index.html']
    yag_hrefs = {a.get('href') for t, a in yag_doc.tags if t == 'a' and a.get('href')}
    for req_href in ('/isletmeler#guvenlik', config['SIRA_URL'] + '/yaghane/ofis'):
        assert req_href in yag_hrefs, ('yaghane/index.html eksik bağlantı', req_href)
    assert any(t == 'a' and a.get('href') == '/yaghane/' and a.get('aria-current') == 'page' for t, a in yag_doc.tags)
    check_screens(yag_doc, 8)
    assert 'şu an e-Fatura ya da müstahsil makbuzu kesmiyor' in ''.join(yag_doc.text)

    # W3: /tezgah Tüccar & Alım alt sayfası doğrulaması
    tez_doc = docs['tezgah/index.html']
    tez_hrefs = {a.get('href') for t, a in tez_doc.tags if t == 'a' and a.get('href')}
    for req_href in ('/isletmeler#guvenlik', web, config['PLAY_URL']):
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
    for req_href in (web, config['PLAY_URL'], config['SIRA_URL'] + '/kvkk', config['SIRA_URL'] + '/bul/'):
        assert req_href in biz_hrefs, ('isletmeler.html eksik bağlantı', req_href)
    for req_id in ('tezgah', 'yaghane', 'nasil', 'guvenlik'):
        assert any(a.get('id') == req_id for _, a in biz_doc.tags), ('isletmeler.html eksik çapa', req_id)
    assert sum(1 for t, a in biz_doc.tags if t == 'article' and 'flow-card' in a.get('class', '').split()) == 4
    assert sum(1 for t, a in biz_doc.tags if t == 'li' and 'step-card' in a.get('class', '').split()) == 3
    assert sum(1 for t, a in biz_doc.tags if t == 'article' and 'diff-card' in a.get('class', '').split()) == 4

    katalog = SITE / 'katalog/yaghane-katalog.pdf'
    assert not katalog.exists()
    for route in ('/katalog/yaghane-katalog.pdf', '/katalog/*'):
        assert redirects.get(route) == '/yaghane/'
        assert route + ' /yaghane/ 302' in (SITE / '_redirects').read_text().splitlines()
    for filename in docs:
        assert 'katalog' not in (SITE / filename).read_text().lower()

    headers = (SITE / '_headers').read_text(encoding='utf-8')
    required_headers = (
        'X-Frame-Options: DENY',
        'Strict-Transport-Security: max-age=31536000\n',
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

    # Mevcut kod bütçesinden yalnız sayfada denetlenen ekran dosyalarını ayır.
    screens = {
        SITE / (a.get('src') or a['srcset']).lstrip('/')
        for t, a in home_doc.tags if t in ('img', 'source')
    }
    size = sum(
        p.stat().st_size
        for p in SITE.rglob('*')
        if p.is_file() and '__pycache__' not in p.parts and 'katalog' not in p.parts and 'fonts' not in p.parts
        and p not in screens
    )
    assert size < 320_000, size
    home_files = [SITE / name for name in ('index.html', 'ana.css', 'ana.js', 'favicon.svg')]
    home_files.extend((SITE / 'fonts').iterdir())
    home_files.extend(screens)
    home_size = sum(p.stat().st_size for p in home_files)
    assert home_size <= 900_000, home_size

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
    print(f'PASS: {len(docs)} HTML, VİTRİN-1 ana sayfa + demo formu + dinamik WHATSAPP_PHONE + yerel woff2, Java fill/mailto, CSP, SVG, katalog kaldırma, 302; ekran ve font hariç {size:,} bayt, ana sayfa {home_size:,} bayt')


if __name__ == '__main__':
    test_site()
