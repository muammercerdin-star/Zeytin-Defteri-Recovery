#!/usr/bin/env python3
"""Statik sitenin sözleşmesi; Java kaynak davranışı bağımsız JVM oracle ile karşılaştırılır."""
import hashlib
import html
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
SITE = ROOT / 'site'
spec = importlib.util.spec_from_file_location('build_legal', SITE / 'tools/build_legal.py')
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)

class Document(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.tags, self.text = [], []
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


def test_site():
    subprocess.run(['python3', str(SITE / 'tools/build_legal.py'), '--check'], check=True)
    config = json.loads((SITE / 'config.json').read_text())
    # Execute the real Android-free Java class, rather than trusting the generator's parser.
    source = ROOT / 'app/src/main/java/com/zeytindefteri/app/LegalDocuments.java'
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        oracle = tmp / 'SiteLegalOracle.java'
        oracle.write_text('''package com.zeytindefteri.app;
import java.nio.file.*;
public class SiteLegalOracle {
 public static void main(String[] args) throws Exception {
  if (args[0].equals("email")) System.out.print(LegalDocuments.CONTACT_EMAIL);
  else if (args[0].equals("subject")) System.out.print(LegalDocuments.deletionSubject());
  else if (args[0].equals("body")) System.out.print(LegalDocuments.deletionBody());
  else System.out.print(LegalDocuments.fill(Files.readString(Path.of(args[0]))));
 }
}''')
        subprocess.run(['java', '-m', 'jdk.compiler/com.sun.tools.javac.Main', '-encoding', 'UTF-8', '-d', str(tmp), str(source), str(oracle)], check=True)
        def java(arg):
            return subprocess.check_output(['java', '-cp', str(tmp), 'com.zeytindefteri.app.SiteLegalOracle', str(arg)]).decode()
        assert config['CONTACT_EMAIL'] == java('email'), 'E-posta uygulamayla farklı'
        for filename, raw in [('gizlilik.html', 'legal_privacy.txt'), ('kvkk.html', 'legal_kvkk.txt'), ('kosullar.html', 'legal_terms.txt')]:
            filled = java(build.RAW / raw)
            assert filled == build.fill((build.RAW / raw).read_text(), build.constants()), 'fill() Java ile farklı'
            doc = Document((SITE / filename).read_text())
            visible = normal(''.join(doc.text))
            # Each whole paragraph must remain contiguous; remove only Markdown presentation markers.
            for paragraph in filled.strip().split('\n\n'):
                clean = re.sub(r'(?m)^(# |- )', '', paragraph)
                assert normal(clean) in visible, (filename, clean)
            assert '{{' not in visible
        deletion = Document((SITE / 'hesap-silme.html').read_text())
        mailtos = [a['href'] for tag, a in deletion.tags if tag == 'a' and a.get('href', '').startswith('mailto:') and '?' in a['href']]
        assert len(mailtos) == 1
        url = urlsplit(mailtos[0])
        query = parse_qs(url.query, keep_blank_values=True)
        assert unquote(url.path) == java('email')
        assert query == {'subject': [java('subject')], 'body': [java('body')]}, 'Silme mailto Java ile farklı'
        # Saklama bölümü başlığına göre bulunur (numarası metin büyüdükçe değişebilir).
        retention = re.search(r'(?ms)^# \d+\. Saklama ve silme\n(.*?)(?=^# \d+\.)', java(build.RAW / 'legal_privacy.txt'))[1]
        assert normal(re.sub(r'(?m)^- ', '', retention)) in normal(''.join(deletion.text))
    docs = {p.relative_to(SITE).as_posix(): Document(p.read_text(encoding='utf-8')) for p in SITE.rglob('*.html')}
    assert len(docs) == 9, sorted(docs)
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
    # İzinli dış adresler: Zeytin Defteri Web (Tezgâh), Yağhane Sırası (ofis/giriş/bul), Google Play ve (varsa) WhatsApp.
    web = config['WEB_URL'].rstrip('/')
    wa_phone = str(config.get('WHATSAPP_PHONE', '')).strip()
    for filename, doc in docs.items():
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
        assert re.search(r'<title>[^<]+</title>', (SITE / filename).read_text(encoding='utf-8'))
        assert not any(t in ('script', 'iframe', 'form', 'style') for t, a in doc.tags), filename
        for tag, attrs in doc.tags:
            assert 'style' not in attrs and not any(k.startswith('on') for k in attrs)
            if tag == 'img':
                assert 'alt' in attrs
            for attribute in ('href', 'src', 'srcset', 'action', 'poster', 'data'):
                if attribute not in attrs:
                    continue
                address = attrs[attribute]
                parsed = urlsplit(address)
                if parsed.scheme == 'mailto':
                    continue
                if address == web:
                    assert filename in ('index.html', 'isletmeler.html'), (filename, address)
                    continue
                if address in (config['SIRA_URL'] + '/yaghane/', config['SIRA_URL'] + '/bul/'):
                    assert filename == 'isletmeler.html', (filename, address)
                    continue
                if address == config['SIRA_URL'] + '/yaghane/ofis':
                    assert filename == 'yaghane/index.html', (filename, address)
                    continue
                if wa_phone and address.startswith('https://wa.me/' + wa_phone + '?text='):
                    assert filename == 'yaghane/index.html', (filename, address)
                    continue
                if address == config['PLAY_URL']:
                    assert filename in ('index.html', 'isletmeler.html'), (filename, address)
                    continue
                assert not parsed.scheme and not parsed.netloc, (filename, address)
                resolved = redirects.get(parsed.path, address) if parsed.path in redirects else address
                resolved_parsed = urlsplit(resolved)
                target = SITE / unquote(resolved_parsed.path.lstrip('/')) if resolved_parsed.path else SITE / filename
                if target.is_dir():
                    target = target / 'index.html'
                assert target.is_file(), (filename, address, target)
                fragment = parsed.fragment or resolved_parsed.fragment
                if fragment:
                    target_rel = target.relative_to(SITE).as_posix()
                    target_doc = docs.get(target_rel)
                    assert target_doc and any(a.get('id') == fragment for _, a in target_doc.tags), (address, resolved)
        if filename not in ('index.html', 'isletmeler.html'):
            assert not re.search(r"play\.google\.com", (SITE / filename).read_text(encoding='utf-8'), re.I), filename
    for css_name in ('style.css', 'site.css'):
        css = (SITE / css_name).read_text(encoding='utf-8')
        assert '@import' not in css and not re.search(r'url\s*\(', css, re.I), css_name
        assert ':focus-visible' in css and '@media' in css, css_name
    site_css = (SITE / 'site.css').read_text(encoding='utf-8')
    css_hash = hashlib.sha256((SITE / 'site.css').read_bytes()).hexdigest()[:8]
    expected_site_css = f'/site.css?v={css_hash}'
    for token in ('#0F1F2A', '#6CC04A', '#EEF2EC', 'min-height: 44px'):
        assert token in site_css, token
    home_doc = docs['index.html']
    home_hrefs = {a.get('href') for t, a in home_doc.tags if t == 'a' and a.get('href')}
    for req_href in ('/index.html', '/yaghane', '/tezgah', '#guvenlik', web, config['PLAY_URL'],
                     '/gizlilik.html', '/kvkk.html', '/kosullar.html', '/hesap-silme.html', '/iletisim.html'):
        assert req_href in home_hrefs, ('index.html eksik bağlantı', req_href)
    assert any(t == 'link' and a.get('href') == expected_site_css for t, a in home_doc.tags), 'index.html /site.css bağlı olmalı'
    assert sum(1 for t, a in home_doc.tags if t == 'article' and 'role-card' in a.get('class', '').split()) == 3
    assert sum(1 for t, a in home_doc.tags if t == 'article' and 'feature-card' in a.get('class', '').split()) == 4
    assert any(a.get('id') == 'guvenlik' for _, a in home_doc.tags)
    assert 'Zeytin Defteri Web ›' in (SITE / 'index.html').read_text(encoding='utf-8')
    # W2: /yaghane Yağ Fabrikası alt sayfası ve katalog PDF doğrulaması
    yag_doc = docs['yaghane/index.html']
    yag_hrefs = {a.get('href') for t, a in yag_doc.tags if t == 'a' and a.get('href')}
    for req_href in ('/index.html', '/yaghane', '/tezgah', '/index.html#guvenlik',
                     '/katalog/yaghane-katalog.pdf', config['SIRA_URL'] + '/yaghane/ofis',
                     '/gizlilik.html', '/kvkk.html', '/kosullar.html', '/hesap-silme.html', '/iletisim.html'):
        assert req_href in yag_hrefs, ('yaghane/index.html eksik bağlantı', req_href)
    assert any(t == 'a' and a.get('href') == '/yaghane' and a.get('aria-current') == 'page' for t, a in yag_doc.tags)
    assert any(t == 'link' and a.get('href') == expected_site_css for t, a in yag_doc.tags), 'yaghane/index.html /site.css bağlı olmalı'
    defined_classes = set(re.findall(r'\.([a-zA-Z_-][a-zA-Z0-9_-]*)', site_css))
    yag_classes = {
        cls
        for _, attrs in yag_doc.tags
        for cls in attrs.get('class', '').split()
    }
    missing_classes = sorted(yag_classes - defined_classes)
    assert not missing_classes, ('yaghane/index.html tanımsız CSS sınıfı', missing_classes)
    assert sum(1 for t, a in yag_doc.tags if t == 'li' and 'mini-badge' in a.get('class', '').split()) == 6
    assert sum(1 for t, a in yag_doc.tags if t == 'article' and 'flow-card' in a.get('class', '').split()) == 4
    assert sum(1 for t, a in yag_doc.tags if t == 'span' and 'flow-num' in a.get('class', '').split()) == 4
    assert sum(1 for t, a in yag_doc.tags if t == 'article' and 'diff-card' in a.get('class', '').split()) == 4
    assert sum(1 for t, a in yag_doc.tags if t == 'span' and 'diff-num' in a.get('class', '').split()) == 4
    katalog = SITE / 'katalog/yaghane-katalog.pdf'
    assert katalog.is_file() and katalog.read_bytes().startswith(b'%PDF-'), 'katalog PDF eksik veya geçersiz'
    assert katalog.stat().st_size <= 1_500_000, katalog.stat().st_size
    headers = (SITE / '_headers').read_text()
    for policy in ["Content-Security-Policy: default-src 'self'", "img-src 'self' data:", "style-src 'self'", "frame-ancestors 'none'", 'Referrer-Policy: no-referrer', 'X-Content-Type-Options: nosniff', 'camera=()', 'microphone=()', 'geolocation=()', '/site.css', 'Cache-Control: public, max-age=0, must-revalidate']:
        assert policy in headers, policy
    size = sum(p.stat().st_size for p in SITE.rglob('*')
               if p.is_file() and '__pycache__' not in p.parts and 'katalog' not in p.parts)
    # Katalog PDF hariç web sayfaları + CSS + ekran görselleri 280 KB bütçesinde kalır.
    assert size < 280_000, size
    photo_dir = SITE / 'assets/screenshots'
    photos = [photo_dir / name for name in ('ana-sayfa.webp', 'bahcelerim.webp', 'elek-kaydi.webp')]
    exists = [p.is_file() for p in photos]
    homepage = (SITE / 'index.html').read_text(encoding='utf-8')
    if any(exists):
        assert all(exists), 'Gerçek ekran galerisi yalnız eksiksiz üçlü setle yayınlanmalı'
        assert sum(p.stat().st_size for p in photos) <= 100_000
        for p in photos:
            b = p.read_bytes()
            assert b[:4] == b'RIFF' and b[8:12] == b'WEBP', p
        assert 'id="gercek-ekranlar"' in homepage
        for p in photos:
            assert ('/assets/screenshots/' + p.name) in homepage
    else:
        assert 'id="gercek-ekranlar"' not in homepage
        assert '/assets/screenshots/' not in homepage
    sitemap = ET.parse(SITE / 'sitemap.xml')
    for loc in sitemap.findall('.//{*}loc'):
        assert loc.text.startswith(config['SITE_URL'].rstrip('/') + '/')
        assert (SITE / urlsplit(loc.text).path.lstrip('/')).is_file()
    assert 'Sitemap: ' + config['SITE_URL'].rstrip('/') + '/sitemap.xml' in (SITE / 'robots.txt').read_text()
    vector = ET.parse(ROOT / 'app/src/main/res/drawable/ic_olive_logo.xml').getroot()
    svg = ET.parse(SITE / 'favicon.svg').getroot()
    ns = '{http://schemas.android.com/apk/res/android}'
    assert [(p.get(ns+'pathData'), p.get(ns+'fillColor')) for p in vector] == [(p.get('d'), p.get('fill')) for p in svg]
    print(f'PASS: {len(docs)} HTML, Java fill/paragraflar/mailto, bağlantılar, metadata, CSP, SVG, PDF; site {size:,} bayt (+ katalog {katalog.stat().st_size:,} bayt)')

if __name__ == '__main__':
    test_site()
