#!/usr/bin/env python3
"""Uygulamanın tek kaynak metinlerinden deterministik statik site üretir (Python 3)."""
import argparse
import hashlib
import html
import json
from pathlib import Path
import re
from urllib.parse import quote, urlsplit
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
TOOLS = Path(__file__).resolve().parent
SITE = ROOT / 'site'
JAVA = ROOT / 'app/src/main/java/com/zeytindefteri/app/LegalDocuments.java'
RAW = ROOT / 'app/src/main/res/raw'


def java_string(value):
    # Java String literal escapes; unicode characters are already UTF-8.
    return re.sub(r'\\(u[0-9a-fA-F]{4}|[btnfr"\'\\])',
                  lambda m: chr(int(m[1][1:], 16)) if m[1].startswith('u') else
                  {'b': '\b', 't': '\t', 'n': '\n', 'f': '\f', 'r': '\r', '"': '"', "'": "'", '\\': '\\'}[m[1]], value)


def constants():
    source = JAVA.read_text(encoding='utf-8')
    return {k: java_string(v) for k, v in re.findall(
        r'static final String (\w+)\s*=\s*"((?:\\.|[^"\\])*)"\s*;', source)}


def method_string(name):
    source = JAVA.read_text(encoding='utf-8')
    body = re.search(r'static String ' + name + r'\(\)\s*\{\s*return (.*?);\s*\}', source, re.S)[1]
    if re.sub(r'"(?:\\.|[^"\\])*"|\s|\+', '', body):
        raise ValueError(f'{name}: desteklenmeyen Java ifadesi; üreticiyi güncelleyin')
    return ''.join(java_string(v) for v in re.findall(r'"((?:\\.|[^"\\])*)"', body))


def fill(text, values):
    if text is None:
        return ''
    # String.trim() removes characters <= U+0020, as in LegalDocuments.fill().
    controller = values['CONTROLLER_NAME'].strip(''.join(chr(i) for i in range(33)))
    controller = controller if len(controller) > 1 else values['CONTROLLER_PENDING']
    for key, value in [('VERI_SORUMLUSU', controller), ('EPOSTA', values['CONTACT_EMAIL']),
                       ('SURUM', values['VERSION']), ('TARIH', values['DATE'])]:
        text = text.replace('{{' + key + '}}', value)
    return text


def blocks(text):
    """Satırları/metni değiştirmeden başlık, liste ve paragraf yapısına dönüştürür."""
    out, paragraph, listing = [], [], False
    def flush():
        if paragraph:
            out.append('<p>' + '<br>\n'.join(html.escape(x) for x in paragraph) + '</p>')
            paragraph.clear()
    for line in text.splitlines():
        if not line.startswith('- ') and listing:
            out.append('</ul>')
            listing = False
        if line.startswith('# '):
            flush()
            number = re.match(r'# (\d+)\.', line)
            anchor = f' id="bolum-{number[1]}"' if number else ''
            out.append(f'<h2{anchor}>' + html.escape(line[2:]) + '</h2>')
        elif line.startswith('- '):
            flush()
            if not listing:
                out.append('<ul>')
                listing = True
            out.append('<li>' + html.escape(line[2:]) + '</li>')
        elif not line:
            flush()
        else:
            paragraph.append(line)
    if listing:
        out.append('</ul>')
    flush()
    return '\n'.join(out)


def clean_url(filename):
    if filename == 'index.html':
        return '/'
    if filename.endswith('/index.html'):
        return '/' + filename[:-len('index.html')]
    if filename.endswith('.html'):
        return '/' + filename[:-len('.html')]
    return '/' + filename


def format_phone_display(digits):
    if digits.startswith('90') and len(digits) == 12:
        return f'+90 {digits[2:5]} {digits[5:8]} {digits[8:10]} {digits[10:12]}'
    return '+' + digits


# Ana sayfa "Fabrikam için yaz" / "WhatsApp'tan yaz" düğmelerinin hazır mesajı (yeni vitrin metni).
ANA_MESAJ = 'Merhaba, yağhanem için Zeytin Defteri hakkında bilgi almak istiyorum.\n\nYağhane adı:\nİlçe:\n'


def render(config_override=None):
    config = dict(json.loads((TOOLS / 'config.json').read_text(encoding='utf-8')))
    if config_override:
        config.update(config_override)
    values = constants()
    if config['CONTACT_EMAIL'] != values['CONTACT_EMAIL']:
        raise ValueError('config CONTACT_EMAIL uygulamanın CONTACT_EMAIL değeriyle aynı olmalı')
    values['CONTACT_EMAIL'] = config['CONTACT_EMAIL']
    base = config['SITE_URL'].rstrip('/')
    parsed = urlsplit(base)
    if parsed.scheme != 'https' or not parsed.netloc or parsed.query or parsed.fragment:
        raise ValueError('SITE_URL geçerli bir HTTPS site adresi olmalı')
    # Zeytin Defteri Web (Tezgâh) ayrı bir sitedir; sitenin izin verdiği tek dış adres budur.
    web = config['WEB_URL'].rstrip('/')
    parsed_web = urlsplit(web)
    if parsed_web.scheme != 'https' or not parsed_web.netloc or parsed_web.path or parsed_web.query or parsed_web.fragment:
        raise ValueError('WEB_URL yalnız https://alan-adi biçiminde olmalı')
    # Google Play sayfası: yalnız bu tam adres (uygulama kimliği sabit).
    play = config['PLAY_URL']
    if play != 'https://play.google.com/store/apps/details?id=com.zeytindefteri.app':
        raise ValueError('PLAY_URL yalnız Zeytin Defteri Play sayfası olabilir')
    # Yağhane sırası (sira.zeytindefteri.tr) ayrı bir web hizmetidir; yalnız işletmeler sayfası bağlantı verir.
    sira = config['SIRA_URL'].rstrip('/')
    parsed_sira = urlsplit(sira)
    if parsed_sira.scheme != 'https' or not parsed_sira.netloc or parsed_sira.path or parsed_sira.query or parsed_sira.fragment:
        raise ValueError('SIRA_URL yalnız https://alan-adi biçiminde olmalı')
    esc = html.escape
    email = esc(config['CONTACT_EMAIL'])
    links = [('/gizlilik', 'Gizlilik'), ('/kvkk', 'KVKK'), ('/kosullar', 'Kullanım Koşulları'),
             ('/hesap-silme', 'Hesap silme'), ('/iletisim', 'İletişim')]
    footer = ('<footer class="site-footer"><div class="footer-inner"><div class="footer-top">'
              '<a class="brand" href="/"><span class="mark" aria-hidden="true">Z</span>Zeytin Defteri</a>'
              '<nav class="footer-nav" aria-label="Site bölümleri">'
              '<a href="/">Ana Sayfa</a>'
              '<a href="/yaghane/">Yağ Fabrikası</a>'
              '<a href="/tezgah/">Tezgâh</a>'
              '<a href="/isletmeler">İşletmeler</a>'
              '<a href="/katalog/yaghane-katalog.pdf" download>Katalog (PDF)</a>'
              '</nav></div><nav aria-label="Yasal bilgiler">' + ''.join(
                  f'<a href="{href}">{label}</a>' for href, label in links) +
              '</nav><p class="footer-copy">© 2026 Zeytin Defteri</p></div></footer>')

    def mailto(subject, body):
        return esc('mailto:' + config['CONTACT_EMAIL'] + '?subject=' + quote(subject, safe='') +
                   '&body=' + quote(body, safe=''))
    wa_phone = str(config.get('WHATSAPP_PHONE', '')).strip()
    if wa_phone:
        if not re.fullmatch(r'[0-9]{10,15}', wa_phone):
            raise ValueError('WHATSAPP_PHONE yalnız 10-15 rakamdan oluşmalı (örn. 905XXXXXXXXX)')
        wa_msg = quote('Merhaba, yağhanem için Zeytin Defteri kurulumu ve deneme hakkında bilgi almak istiyorum.', safe='')
        kurulum_url = esc(f'https://wa.me/{wa_phone}?text={wa_msg}')
        kurulum_nav = 'WhatsApp Kurulum'
        kurulum_hero = 'WhatsApp ile Kurulum İste'
        kurulum_alt = "WhatsApp'tan Yaz →"
        vitrin_wa_msg = quote('Merhaba, Zeytin Defteri yağhane yönetim sistemi için 15 dk canlı demo talep ediyorum.', safe='')
        vitrin_wa_url = esc(f'https://wa.me/{wa_phone}?text={vitrin_wa_msg}')
        vitrin_wa_attrs = ' target="_blank" rel="noopener"'
        vitrin_form_cta = 'WhatsApp ile Canlı Demo Başlat'
        phone_display = esc(format_phone_display(wa_phone))
        vitrin_contact_links = (
            f'<a href="tel:+{esc(wa_phone)}">{phone_display}</a>'
            f'<a href="{vitrin_wa_url}" target="_blank" rel="noopener">WhatsApp Demo Hattı</a>'
            f'<a href="mailto:{email}">{email}</a>'
        )
        iletisim_url = esc(f'https://wa.me/{wa_phone}?text={quote(ANA_MESAJ, safe="")}')
        iletisim_etiket = "WhatsApp'tan yaz"
        form_not = "Mesaj, sen WhatsApp'ta ya da e-postada Gönder'e basınca bize ulaşır."
    else:
        kurulum_url = mailto('Yağhane kurulum ve deneme talebi',
                             'Merhaba,\nYağhanem için Zeytin Defteri kurulumu ve ücretsiz deneme hakkında bilgi almak istiyorum.\n\n'
                             'Yağhane adı:\nİlçe:\nGünlük ortalama müşteri:\nTelefonum:\n')
        kurulum_nav = 'Kurulum İste'
        kurulum_hero = 'E-posta ile Kurulum İste'
        kurulum_alt = 'Kurulum Talebi Yaz →'
        vitrin_wa_url = mailto('Zeytin Defteri 15 Dk Canlı Demo Talebi',
                               'Merhaba,\nZeytin Defteri yağhane yönetim sistemi için 15 dk canlı demo talep ediyorum.\n\n'
                               'Ad Soyad:\nFabrika Adı / İlçe:\nCep Telefonu:\n')
        vitrin_wa_attrs = ''
        vitrin_form_cta = 'Canlı Demo Talebi Gönder'
        vitrin_contact_links = (
            f'<a href="mailto:{email}">{email}</a>'
            '<a href="#demo-form">15 Dk Canlı Demo Talep Et</a>'
        )
        iletisim_url = mailto('Yağhane kurulum ve deneme talebi', ANA_MESAJ)
        iletisim_etiket = 'Fabrikam için yaz'
        form_not = "Mesaj, sen e-postada Gönder'e basınca bize ulaşır."
    css_hash = hashlib.sha256((SITE / 'site.css').read_bytes()).hexdigest()[:8]
    site_css_href = f'/site.css?v={css_hash}'
    vitrin_css_hash = hashlib.sha256((SITE / 'vitrin.css').read_bytes()).hexdigest()[:8]
    vitrin_css_href = f'/vitrin.css?v={vitrin_css_hash}'
    vitrin_js_hash = hashlib.sha256((SITE / 'vitrin.js').read_bytes()).hexdigest()[:8]
    vitrin_js_href = f'/vitrin.js?v={vitrin_js_hash}'
    head_meta = (
        '<meta property="og:type" content="website">\n'
        '<meta property="og:locale" content="tr_TR">\n'
        f'<meta property="og:image" content="{esc(base)}/og.png">\n'
        '<meta property="og:image:width" content="1200">\n'
        '<meta property="og:image:height" content="630">\n'
        '<meta name="twitter:card" content="summary_large_image">\n'
        '<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n'
    )
    ana_css_hash = hashlib.sha256((SITE / 'ana.css').read_bytes()).hexdigest()[:8]
    ana_js_hash = hashlib.sha256((SITE / 'ana.js').read_bytes()).hexdigest()[:8]
    # Ana sayfa yazı tipleri sitenin kendi .woff2 dosyalarıdır (dış kaynak ve data: yok; CSP default-src 'self').
    head_ana = (head_meta +
                '<link rel="preload" href="/fonts/archivo-latin.woff2" as="font" type="font/woff2" crossorigin>\n'
                f'<link rel="stylesheet" href="/ana.css?v={ana_css_hash}">')
    head_shared = head_meta + f'<link rel="stylesheet" href="{site_css_href}">'
    head_vitrin = head_meta + f'<link rel="stylesheet" href="{vitrin_css_href}">'

    def build_nav(active_href, security_href, cta_href=None, cta_label=None, mobile_cta_label=None):
        items = [
            ('/', 'Ana Sayfa'),
            ('/yaghane/', 'Yağ Fabrikası'),
            ('/tezgah/', 'Tezgâh'),
            (security_href, 'Güvenlik'),
        ]
        nav_links = ''.join(
            f'<a href="{href}"' + (' aria-current="page"' if href == active_href else '') + f'>{label}</a>'
            for href, label in items
        )
        cta_html = f'<a class="nav-cta" href="{cta_href}">{esc(cta_label)}</a>' if cta_href else ''
        mobile_extra = ''
        if cta_href:
            m_label = mobile_cta_label or cta_label
            mobile_extra = f'<a class="mobile-cta" href="{cta_href}">{esc(m_label)}</a>'
        return (
            '<header class="site-nav"><div class="nav-inner">'
            '<a class="brand" href="/" aria-label="Zeytin Defteri ana sayfa">'
            '<span class="mark" aria-hidden="true">Z</span>Zeytin Defteri</a>'
            f'<nav class="primary-nav" aria-label="Ana menü">{nav_links}</nav>'
            f'{cta_html}'
            '<details class="mobile-menu"><summary>Menü</summary>'
            f'<nav aria-label="Mobil menü">{nav_links}{mobile_extra}</nav>'
            '</details></div></header>'
        )

    tezgah_steps = (
        '<ol class="steps-grid">'
        '<li class="step-card"><div class="flow-head"><span class="step-num">01</span><h3>Tezgâh\'ı Açın</h3></div>'
        '<p>Telefondaki Zeytin Defteri uygulamasında <strong>Tezgâh → Bilgisayara bağlan</strong> yoluna girin.</p></li>'
        '<li class="step-card"><div class="flow-head"><span class="step-num">02</span><h3>QR Kodu Okutun</h3></div>'
        '<p>Bilgisayarda <strong>web.zeytindefteri.tr</strong> adresini açın ve ekrandaki tek kullanımlık QR kodu telefonunuzla okutun.</p></li>'
        '<li class="step-card"><div class="flow-head"><span class="step-num">03</span><h3>Telefondan Onaylayın</h3></div>'
        '<p>Bilgisayara bir ad verip telefondan yetki verin. Alımlar, ödemeler ve kalan borçlar canlı ekrana gelsin.</p></li>'
        '</ol>'
    )
    shared = {
        '{{SITE_BASE}}': esc(base),
        '{{SITE_CSS}}': site_css_href,
        '{{HEAD_SHARED}}': head_shared,
        '{{HEAD_VITRIN}}': head_vitrin,
        '{{VITRIN_JS}}': vitrin_js_href,
        '{{HEAD_ANA}}': head_ana,
        '{{ANA_JS}}': f'/ana.js?v={ana_js_hash}',
        '{{ILETISIM_URL}}': iletisim_url,
        '{{ILETISIM_ETIKET}}': esc(iletisim_etiket),
        '{{FORM_NOT}}': esc(form_not),
        '{{VITRIN_WA_URL}}': vitrin_wa_url,
        '{{VITRIN_WA_ATTRS}}': vitrin_wa_attrs,
        '{{VITRIN_CONTACT_LINKS}}': vitrin_contact_links,
        '{{VITRIN_FORM_CTA}}': vitrin_form_cta,
        '{{WHATSAPP_PHONE}}': esc(wa_phone),
        '{{CONTACT_EMAIL}}': email,
        '{{TEZGAH_ADIMLAR}}': tezgah_steps,
        '{{WEB_URL}}': esc(web),
        '{{PLAY_URL}}': esc(play),
        '{{SIRA_URL}}': esc(sira),
        '{{KURULUM_URL}}': kurulum_url,
        '{{KURULUM_NAV_ETIKET}}': esc(kurulum_nav),
        '{{KURULUM_HERO_ETIKET}}': esc(kurulum_hero),
        '{{KURULUM_ALT_ETIKET}}': esc(kurulum_alt),
        '{{YAGHANE_MAILTO}}': mailto('Yağhane sırası başvurusu',
                                     'Merhaba,\nYağhanem için Yağhane sırası hizmetini kullanmak istiyorum.\n\n'
                                     'Yağhane adı:\nİlçe:\nGünlük ortalama müşteri:\nTelefonum:\n'),
        '{{HABER_MAILTO}}': mailto('Zeytin Defteri erken erişim',
                                   'Merhaba,\nZeytin Defteri erken erişimine katılmak istiyorum.\n\n'
                                   'Adım:\nİlçem:\nGoogle Play e-postam:\n'),
        '{{ISLETME_MAILTO}}': mailto('Zeytin Defteri işletme ön kaydı',
                                     'Merhaba,\nİşletmem için Zeytin Defteri hakkında bilgi almak istiyorum.\n\n'
                                     'İşletme türü (tüccar / yağhane):\nAdım:\nİlçem:\nTelefonum:\n'),
        '{{NAV_YAGHANE}}': build_nav('/yaghane/', '/#guvenlik', kurulum_url, kurulum_nav),
        '{{NAV_TEZGAH}}': build_nav('/tezgah/', '/#guvenlik', esc(web), "Web'i Aç", 'Zeytin Defteri Web ›'),
        '{{NAV_ISLETMELER}}': build_nav('#guvenlik', '#guvenlik', esc(web), "Web'i Aç", 'Zeytin Defteri Web ›'),
        '{{FOOTER}}': footer,
    }

    def marketing(template_name, required_site_url=2):
        text = (TOOLS / template_name).read_text(encoding='utf-8')
        if text.count('{{SITE_URL}}') != required_site_url:
            raise ValueError(f'{template_name}: {required_site_url} SITE_URL alanı bekleniyordu')
        text = text.replace('{{SITE_URL}}', esc(base))
        for key, value in shared.items():
            text = text.replace(key, value)
        if '{{' in text:
            raise ValueError(f'{template_name}: doldurulmamış alan kaldı')
        return text
    doc_nav = build_nav(None, '/#guvenlik')

    def page(filename, title, description, body):
        is_404 = filename == '404.html'
        page_url = f'{esc(base)}/404.html' if is_404 else f'{esc(base)}{clean_url(filename)}'
        extra_meta = '<meta name="robots" content="noindex">' if is_404 else f'<link rel="canonical" href="{page_url}">'
        return f'''<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0F1F2A">
<title>{esc(title)} · Zeytin Defteri</title>
<meta name="description" content="{esc(description)}">
<meta property="og:title" content="{esc(title)} · Zeytin Defteri">
<meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{page_url}">
{extra_meta}
{head_shared}
</head>
<body>
<a class="skip" href="#icerik">İçeriğe geç</a>
<div class="shell">
{doc_nav}
<main id="icerik" class="doc-main">{body}</main>
{footer}
</div>
</body>
</html>
'''
    output = {}
    legal = {}
    for file, raw in [('gizlilik.html', 'legal_privacy.txt'), ('kvkk.html', 'legal_kvkk.txt'), ('kosullar.html', 'legal_terms.txt')]:
        text = fill((RAW / raw).read_text(encoding='utf-8'), values)
        legal[file] = text
        lines = text.splitlines()
        body = '<article class="document"><h1>' + esc(lines[0]) + '</h1>\n' + blocks('\n'.join(lines[1:])) + '</article>'
        output[file] = page(file, lines[0], f'Zeytin Defteri {lines[0]}; sürüm {values["VERSION"]}, {values["DATE"]}.', body)
    # B2B ana sayfa vitrini doğrudan home.template şablonundan üretilir.
    output['index.html'] = marketing('home.template')
    output['isletmeler.html'] = marketing('isletmeler.template')
    output['yaghane/index.html'] = marketing('yaghane.template')
    output['tezgah/index.html'] = marketing('tezgah.template')
    subject, body = method_string('deletionSubject'), method_string('deletionBody')
    mailto = 'mailto:' + config['CONTACT_EMAIL'] + '?subject=' + quote(subject, safe='') + '&body=' + quote(body, safe='')
    # Bölüm numarası metinde değişebilir (ör. yeni bölüm eklenince 10 → 12); başlığa göre bulunur.
    retention_match = re.search(r'(?m)^# (\d+)\. Saklama ve silme\n(.*?)(?=^# \d+\.)', legal['gizlilik.html'], re.S | re.M)
    retention_no = retention_match[1]
    retention = retention_match[2].rstrip()
    output['hesap-silme.html'] = page('hesap-silme.html', 'Hesap ve veri silme', 'Zeytin Defteri hesabını uygulamadan silme adımları ve e-posta ile hesap silme talebi.', f'''
<article class="document"><h1>Hesap ve veri silme</h1><p>Zeytin Defteri hesabın için iki başvuru yolu:</p>
<h2>Uygulama içinden</h2><ol><li>Zeytin Defteri'nde hesabına giriş yap ve <strong>Ayarlar</strong> ekranını aç.</li><li><strong>Hesabımı Sil</strong> satırına dokun.</li><li><strong>Hesabını sil</strong> penceresindeki açıklamayı oku. Bu işlem geri alınamaz.</li><li>Onay alanına <strong>SİL</strong> yaz ve <strong>Hesabımı sil</strong> düğmesine dokun.</li></ol>
<p><strong>Yeniden giriş gerekli</strong> uyarısı çıkarsa çıkış yapıp tekrar giriş yap; ardından aynı adımları tekrarla. Başarılı işlem sonunda <strong>Hesabın ve verilerin silindi.</strong> mesajıyla giriş ekranına dönersin.</p>
<p>Misafir oturumunda bulut hesabı yoktur; uygulama yalnız bu telefondaki misafir verilerini silme onayı ister.</p>
<h2>Uygulamaya erişemiyorsan</h2><p>Hesabında kayıtlı e-posta adresinden <a href="mailto:{email}">{email}</a> adresine yaz. Uygulamadaki <strong>E-posta ile talep et</strong> seçeneğiyle aynı konu ve metni hazırlamak için:</p>
<p><a class="btn btn-primary" href="{esc(mailto)}">Hesap silme e-postasını hazırla</a></p><p>Bağlantı e-posta uygulamanı açar; mesajı kontrol edip sen gönderirsin. Açılmazsa aşağıdaki konu ve metni kopyalayabilirsin.</p>
<h3>Konu</h3><p class="mail-subject">{esc(subject)}</p><h3>Mesaj</h3><pre class="mail-body">{esc(body)}</pre>
<h2>Hangi veriler silinir, hangileri saklanabilir?</h2><p>Aşağıdaki metin, <a href="/gizlilik#bolum-{retention_no}">Gizlilik Politikası — {retention_no}. Saklama ve silme</a> bölümünden aynen alınmıştır. Sürüm {esc(values['VERSION'])} · {esc(values['DATE'])}</p><div class="retention">{blocks(retention)}</div></article>''')
    output['iletisim.html'] = page('iletisim.html', 'İletişim', 'Zeytin Defteri destek, öneri, hata bildirimi, hesap silme ve kişisel veri başvuruları için iletişim adresi.', f'''<article class="document"><p class="eyebrow">BİZE YAZ</p><h1>İletişim</h1><p>Uygulamayla ilgili soruların, önerilerin ve hata bildirimlerin için yazabilirsin. Hesap silme ve kişisel verilerine ilişkin başvurularını da bu adrese iletebilirsin.</p><p><a class="contact-email" href="mailto:{email}">{email}</a></p><p>Hesap silme başvurusu için <a href="/hesap-silme">hesap silme adımlarını</a> inceleyebilirsin.</p></article>''')
    output['404.html'] = page('404.html', 'Sayfa bulunamadı', 'Aradığın sayfa bulunamadı. Zeytin Defteri ana sayfasına dönebilirsin.', '<section class="document"><p class="eyebrow">404</p><h1>Bu sayfayı bulamadık.</h1><p>Bağlantı değişmiş olabilir. Ana sayfadan veya ürün sayfalarından devam edebilirsin.</p><div class="doc-actions"><a class="btn btn-primary" href="/">Ana sayfaya dön</a><a class="btn btn-outline" href="/yaghane/">Yağ Fabrikası</a><a class="btn btn-outline" href="/tezgah/">Tezgâh</a></div></section>')
    output['robots.txt'] = f'User-agent: *\nAllow: /\nSitemap: {base}/sitemap.xml\n'
    pages = [x for x in output if x.endswith('.html') and x != '404.html']
    output['sitemap.xml'] = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'  <url><loc>{esc(base)}{clean_url(name)}</loc></url>\n' for name in pages) + '</urlset>\n'
    vector = ET.parse(ROOT / 'app/src/main/res/drawable/ic_olive_logo.xml').getroot()
    ns = '{http://schemas.android.com/apk/res/android}'
    paths = ''.join(f'  <path fill="{p.attrib[ns + "fillColor"]}" d="{p.attrib[ns + "pathData"]}"/>\n' for p in vector.findall('path'))
    output['favicon.svg'] = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">\n' + paths + '</svg>\n'
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Dosya yazmadan sapmaları denetle')
    args = parser.parse_args()
    output = render()
    stale = []
    for name, content in output.items():
        path = SITE / name
        if args.check:
            if not path.exists() or path.read_bytes() != content.encode('utf-8'):
                stale.append(name)
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content.encode('utf-8'))
    if stale:
        raise SystemExit('Üretim sapması: ' + ', '.join(stale))
    print(f'{len(output)} dosya: ' + ('kaynaklarla birebir aynı' if args.check else 'üretildi'))


if __name__ == '__main__':
    main()
