"""Extract links and short, independently searchable passages from HTML."""

from html.parser import HTMLParser
from urllib.parse import urldefrag, urljoin, urlsplit, urlunsplit


def web_url(raw, base=""):
    try:
        parts = urlsplit(urldefrag(urljoin(base, raw)).url)
        if parts.scheme not in {"http", "https"} or not parts.hostname or parts.username is not None:
            return None
        host = parts.hostname.lower()
        if ":" in host:
            host = f"[{host}]"
        if parts.port is not None and parts.port != {"http": 80, "https": 443}[parts.scheme]:
            host += f":{parts.port}"
        return urlunsplit((parts.scheme, host, parts.path or "/", parts.query, ""))
    except ValueError:
        return None


class PageParser(HTMLParser):
    boundaries = {"article", "div", "p", "section", "li", "tr", "ul", "ol",
                  "h1", "h2", "h3", "h4", "h5", "h6", "main", "title", "blockquote"}
    ignored = {"script", "style", "noscript", "template", "svg", "nav", "footer", "head"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.hidden = []
        self.heading_level = 0
        self.pending = []
        self.blocks = []
        self.links = []
        self.base = None

    def flush(self):
        text = " ".join("".join(self.pending).split())
        if text:
            self.blocks.append((self.heading_level, text))
        self.pending.clear()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "a" and values.get("href") and not any(t in self.hidden for t in ("template", "svg")):
            self.links.append(values["href"])
        if tag == "base" and self.base is None and values.get("href"):
            self.base = values["href"]
        if tag in self.ignored:
            self.hidden.append(tag)
        elif not self.hidden:
            if tag in self.boundaries:
                self.flush()
                if tag in {"h1", "h2", "h3", "h4", "h5", "h6"}:
                    self.heading_level = int(tag[1])
            elif tag in {"br", "td", "th"}:
                self.pending.append(" ")

    def handle_endtag(self, tag):
        if self.hidden:
            if self.hidden[-1] == tag:
                self.hidden.pop()
        elif tag in self.boundaries:
            self.flush()
            if tag == f"h{self.heading_level}":
                self.heading_level = 0

    def handle_data(self, data):
        if not self.hidden:
            self.pending.append(data)

    def finish(self):
        self.close()
        self.flush()
        passages = []
        headings = {}
        for level, block in self.blocks:
            if level:
                headings = {n: title for n, title in headings.items() if n < level}
                headings[level] = block
                continue
            # Keep each rule with its section title; a title by itself is rarely evidence.
            prefix = " > ".join(headings.values())[:240]
            prefix = prefix + " — " if prefix else ""
            # Split exceptionally long blocks at word boundaries.
            chunk = []
            size = 0
            for word in block.split():
                if chunk and len(prefix) + size + len(word) > 900:
                    passages.append(prefix + " ".join(chunk))
                    chunk, size = [], 0
                chunk.append(word)
                size += len(word) + 1
            if chunk:
                passages.append(prefix + " ".join(chunk))
        return list(dict.fromkeys(passages))


def parse_page(html, url, origin):
    parser = PageParser()
    parser.feed(html)
    passages = parser.finish()
    base = web_url(parser.base, url) if parser.base else url
    links = []
    for raw in parser.links:
        link = web_url(raw, base or url)
        if link and urlsplit(link)[:2] == origin:
            links.append(link)
    return passages, list(dict.fromkeys(links))
