function decodeXmlEntities(text) {
  return String(text || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function isSafePublicUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl));
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function searchArxiv(query, maxResults = 4) {
  const clean = String(query || '').trim();
  if (!clean) return [];

  const url = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(
    clean
  )}&start=0&max_results=${maxResults}&sortBy=relevance&sortOrder=descending`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'NeuralLab/2.0 (Educational Research Companion)' },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];

    return entries
      .map((entry, idx) => {
        const idMatch = entry.match(/<id>([\s\S]*?)<\/id>/);
        const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
        const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/);
        const pubMatch = entry.match(/<published>([\s\S]*?)<\/published>/);
        const authorMatches = [...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)];

        const title = decodeXmlEntities(titleMatch?.[1] || '');
        const rawUrl = decodeXmlEntities(idMatch?.[1] || '');
        const year = pubMatch?.[1]?.slice(0, 4);
        if (!title || !rawUrl) return null;

        return {
          id: `arxiv-${idx + 1}`,
          title,
          authors: authorMatches.map((m) => decodeXmlEntities(m[1])).slice(0, 5),
          year: year ? Number(year) : undefined,
          url: rawUrl.replace(/^http:\/\//, 'https://'),
          source: 'arxiv',
          verified: true,
          abstract: decodeXmlEntities(summaryMatch?.[1] || '').slice(0, 900),
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function searchSemanticScholar(query, limit = 3) {
  const clean = String(query || '').trim();
  if (!clean) return [];

  const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(
    clean
  )}&limit=${limit}&fields=title,authors,year,url,abstract`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'NeuralLab/2.0' },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const papers = Array.isArray(data?.data) ? data.data : [];

    return papers
      .map((p, idx) => {
        if (!p?.title) return null;
        return {
          id: `s2-${idx + 1}`,
          title: String(p.title).trim(),
          authors: Array.isArray(p.authors)
            ? p.authors.map((a) => String(a?.name || '').trim()).filter(Boolean).slice(0, 5)
            : [],
          year: typeof p.year === 'number' ? p.year : undefined,
          url: typeof p.url === 'string' ? p.url : undefined,
          source: 'semantic_scholar',
          verified: true,
          abstract: typeof p.abstract === 'string' ? p.abstract.slice(0, 900) : '',
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPublicResourceUrl(rawUrl) {
  if (!isSafePublicUrl(rawUrl)) {
    throw new Error('URL must be a valid public http:// or https:// resource.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(rawUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'NeuralLab/2.0' },
    });
    if (!res.ok) {
      throw new Error(`Resource returned HTTP ${res.status}`);
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const rawText = await res.text();
    let title = rawUrl;
    let excerpt = '';

    if (contentType.includes('html') || rawText.includes('<html')) {
      const titleMatch = rawText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (titleMatch?.[1]) {
        title = decodeXmlEntities(titleMatch[1]);
      }
      excerpt = decodeXmlEntities(
        rawText
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
      ).slice(0, 4000);
    } else {
      excerpt = rawText.slice(0, 4000);
    }

    return {
      reference: {
        id: 'user-url-1',
        title,
        authors: [],
        url: rawUrl,
        source: 'user_url',
        verified: true,
        abstract: excerpt.slice(0, 600),
      },
      excerpt,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function classifyTopic(topic, references) {
  const clean = String(topic || '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 1 && clean.length <= 4 && !/mae|vit|rnn|cnn|gan|vae/i.test(clean)) {
    return 'ambiguous_term';
  }
  const hasRecentPaper = references.some((r) => Number(r.year) >= 2021);
  if (
    hasRecentPaper ||
    /arxiv|paper|mae|dinov2|mamba|flashattention|token|diffusion|vlm|lora|dpo/i.test(clean)
  ) {
    return 'recent_research';
  }
  return 'established_concept';
}

export async function retrieveTopicResearch({ topic, url, description }) {
  const query = [topic, description].filter(Boolean).join(' ').slice(0, 200);
  const warnings = [];

  const tasks = [searchArxiv(query, 4), searchSemanticScholar(query, 3)];
  if (url && String(url).trim()) {
    tasks.push(
      fetchPublicResourceUrl(String(url).trim()).catch((err) => {
        warnings.push(`Provided URL could not be retrieved: ${err.message}`);
        return null;
      })
    );
  }

  const [arxivRefs, s2Refs, urlResult] = await Promise.all(tasks);
  const merged = [];
  const seenTitles = new Set();

  if (urlResult?.reference) {
    seenTitles.add(urlResult.reference.title.toLowerCase());
    merged.push(urlResult.reference);
  }

  for (const ref of [...(arxivRefs || []), ...(s2Refs || [])]) {
    const key = ref.title.toLowerCase();
    if (!seenTitles.has(key)) {
      seenTitles.add(key);
      merged.push(ref);
    }
  }

  const classification = classifyTopic(topic, merged);
  if (merged.length === 0) {
    warnings.push(
      'No external papers could be retrieved right now. Generated explanations will be labeled as AI background knowledge.'
    );
  }

  return {
    classification,
    references: merged.slice(0, 6),
    urlExcerpt: urlResult?.excerpt || '',
    warnings,
  };
}
