/**
 * searchService.js
 * Hybrid Semantic & Keyword Search Engine and Related Notes Recommendation Service.
 *
 * Implements:
 * 1. Natural Language Query Tokenization & Stopword Filtering
 * 2. Academic Concept & Semantic Expansion Dictionary (e.g. "plants prepare food" -> "photosynthesis")
 * 3. Multi-field Weighted Relevance Scoring (Title, Topics, Keywords, Definitions, Summary, Text)
 * 4. Human-readable Match Explanations & Snippet Extraction
 * 5. Content-based Related Notes Recommendation Engine
 */

const STOP_WORDS = new Set([
  "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are",
  "as", "at", "be", "because", "been", "before", "being", "below", "between", "both", "but",
  "by", "can", "could", "did", "do", "does", "doing", "down", "during", "each", "few", "for",
  "from", "further", "had", "has", "have", "having", "he", "her", "here", "hers", "herself",
  "him", "himself", "his", "how", "i", "if", "in", "into", "is", "it", "its", "itself", "just",
  "me", "more", "most", "my", "myself", "no", "nor", "not", "now", "of", "off", "on", "once",
  "only", "or", "other", "ought", "our", "ours", "ourselves", "out", "over", "own", "same",
  "she", "should", "so", "some", "such", "than", "that", "the", "their", "theirs", "them",
  "themselves", "then", "there", "these", "they", "this", "those", "through", "to", "too",
  "under", "until", "up", "very", "was", "we", "were", "what", "when", "where", "which",
  "while", "who", "whom", "why", "with", "would", "you", "your", "yours", "yourself",
  "tell", "explain", "give", "notes", "show", "describe", "find", "search", "learn"
]);

// Academic conceptual mappings for natural language semantic expansion
const CONCEPT_MAPPINGS = [
  {
    patterns: [/plants?.*(make|prepare|produce|cook).*food/i, /food.*plants?/i, /light.*energy.*glucose/i, /chloroplast/i],
    concepts: ["photosynthesis", "chlorophyll", "chloroplast", "glucose", "light reaction", "calvin cycle", "autotroph", "carbon dioxide", "plant"]
  },
  {
    patterns: [/inherit(ance)?.*java/i, /java.*inherit(ance)?/i, /oop.*inherit(ance)?/i, /subclass.*superclass/i],
    concepts: ["inheritance", "java", "oop", "polymorphism", "subclass", "superclass", "extends", "abstract class", "encapsulation"]
  },
  {
    patterns: [/human.*body/i, /body.*function/i, /anatomy/i, /physiology/i, /organs?/i],
    concepts: ["biology", "anatomy", "physiology", "circulatory", "respiratory", "nervous system", "digestive", "heart", "cells"]
  },
  {
    patterns: [/machine.*learning/i, /how.*ml.*works?/i, /artificial.*intelligence/i, /deep.*learning/i],
    concepts: ["machine learning", "artificial intelligence", "neural network", "training", "supervised", "unsupervised", "model", "algorithm", "dataset"]
  },
  {
    patterns: [/cpu.*schedul/i, /process.*schedul/i, /round.*robin/i, /fcfs/i, /sjf/i, /context.*switch/i],
    concepts: ["cpu scheduling", "operating systems", "dispatcher", "preemptive", "first come first served", "round robin", "shortest job first", "process", "thread"]
  },
  {
    patterns: [/database/i, /sql/i, /rdbms/i, /nosql/i, /mongodb/i, /relational/i],
    concepts: ["database", "sql", "query", "table", "schema", "normalization", "acid", "relational", "mongodb", "primary key"]
  },
  {
    patterns: [/computer.*network/i, /osi.*model/i, /tcp.*ip/i, /networking/i],
    concepts: ["networking", "network", "osi model", "tcp ip", "packet", "router", "switch", "protocol", "lan", "wan", "http"]
  },
  {
    patterns: [/data.*structur/i, /binary.*tree/i, /linked.*list/i, /stack.*queue/i, /algorithm/i],
    concepts: ["data structures", "algorithms", "array", "linked list", "binary search tree", "stack", "queue", "graph", "hash map", "time complexity"]
  },
  {
    patterns: [/compiler/i, /syntax.*tree/i, /parsing/i, /lexical.*analy/i],
    concepts: ["compiler", "lexical analysis", "syntax", "grammar", "parser", "ast", "tokens", "code generation"]
  },
  {
    patterns: [/deadlock/i, /resource.*allocation/i, /banker.*algorithm/i],
    concepts: ["deadlock", "concurrency", "mutex", "semaphore", "bankers algorithm", "mutual exclusion", "resource allocation"]
  },
  {
    patterns: [/virtual.*memory/i, /paging/i, /page.*replacement/i, /tlb/i],
    concepts: ["virtual memory", "paging", "segmentation", "page fault", "page replacement", "fifo", "lru", "tlb"]
  }
];

/**
 * Tokenize a text string into normalized terms.
 */
export function tokenize(text = "") {
  return String(text)
    .toLowerCase()
    .replace(/[^\w\s-]/g, " ")
    .split(/[\s-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

/**
 * Extract semantic expansion terms for a query.
 */
export function expandQueryConcepts(query = "") {
  const normalizedQuery = query.toLowerCase().trim();
  const tokens = tokenize(normalizedQuery);
  const expandedSet = new Set(tokens);

  for (const { patterns, concepts } of CONCEPT_MAPPINGS) {
    for (const pat of patterns) {
      if (pat.test(normalizedQuery)) {
        for (const c of concepts) {
          expandedSet.add(c.toLowerCase());
          tokenize(c).forEach((t) => expandedSet.add(t));
        }
        break;
      }
    }
  }

  return {
    rawQuery: query,
    tokens,
    expandedConcepts: Array.from(expandedSet)
  };
}

/**
 * Extract a highlighted contextual text preview where match terms appear.
 */
function extractContextSnippet(text = "", queryTerms = [], maxLen = 140) {
  if (!text) return "";
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;

  const lower = cleaned.toLowerCase();
  let bestPos = -1;

  for (const term of queryTerms) {
    if (!term || term.length < 3) continue;
    const pos = lower.indexOf(term.toLowerCase());
    if (pos !== -1) {
      bestPos = pos;
      break;
    }
  }

  if (bestPos === -1) {
    return cleaned.slice(0, maxLen) + "...";
  }

  const start = Math.max(0, bestPos - 35);
  const end = Math.min(cleaned.length, bestPos + maxLen - 35);
  let snippet = cleaned.slice(start, end).trim();

  if (start > 0) snippet = "..." + snippet;
  if (end < cleaned.length) snippet = snippet + "...";

  return snippet;
}

/**
 * Calculate multi-field relevance score and match reason for a note against a query.
 */
export function scoreNoteRelevance(note, queryData) {
  const { rawQuery, tokens, expandedConcepts } = queryData;
  const rawLower = rawQuery.toLowerCase().trim();

  const titleLower = (note.title || "").toLowerCase();
  const descLower = (note.description || "").toLowerCase();
  const summaryLower = (note.summary || note.quickSummary || note.detailedSummary || "").toLowerCase();
  const textLower = (note.textContent || "").toLowerCase();

  const keywords = Array.isArray(note.keywords) ? note.keywords.map((k) => String(k).toLowerCase()) : [];
  const topics = Array.isArray(note.importantTopics) ? note.importantTopics.map((t) => String(t).toLowerCase()) : [];
  const definitions = Array.isArray(note.importantDefinitions)
    ? note.importantDefinitions.map((d) => `${d.term || ""} ${d.definition || ""}`.toLowerCase())
    : [];
  const keyPoints = Array.isArray(note.keyPoints) ? note.keyPoints.map((p) => String(p).toLowerCase()) : [];

  let score = 0;
  const matchReasons = [];
  let matchedConcept = "";

  // 1. Exact or partial title match (Highest Priority)
  if (titleLower === rawLower) {
    score += 120;
    matchReasons.push("Exact Title Match");
  } else if (titleLower.includes(rawLower)) {
    score += 85;
    matchReasons.push("Title contains query");
  } else {
    // Check token overlap in title
    let titleTokenHits = 0;
    for (const token of tokens) {
      if (titleLower.includes(token)) {
        titleTokenHits++;
        score += 35;
      }
    }
    if (titleTokenHits > 0) {
      matchReasons.push(`Title matches ${titleTokenHits} query term(s)`);
    }
  }

  // 2. Keyword & Important Topic Matches (Very High Priority)
  const combinedTags = [...keywords, ...topics];
  let tagMatches = 0;
  for (const tag of combinedTags) {
    if (tag.includes(rawLower) || rawLower.includes(tag)) {
      score += 55;
      tagMatches++;
      if (!matchedConcept) matchedConcept = tag;
    } else {
      for (const token of tokens) {
        if (tag.includes(token)) {
          score += 20;
          tagMatches++;
          if (!matchedConcept) matchedConcept = tag;
        }
      }
    }
  }
  if (tagMatches > 0 && !matchReasons.includes("Exact Title Match")) {
    matchReasons.push(`Matched ${tagMatches} concept keyword(s)`);
  }

  // 3. Semantic Concept Matches (from expanded conceptual terms)
  let semanticConceptHits = 0;
  for (const concept of expandedConcepts) {
    if (concept.length < 3) continue;

    // Match in title
    if (titleLower.includes(concept)) {
      score += 40;
      semanticConceptHits++;
      if (!matchedConcept) matchedConcept = concept;
    }
    // Match in tags
    for (const tag of combinedTags) {
      if (tag.includes(concept)) {
        score += 30;
        semanticConceptHits++;
        if (!matchedConcept) matchedConcept = tag;
      }
    }
    // Match in definitions
    for (const def of definitions) {
      if (def.includes(concept)) {
        score += 25;
        semanticConceptHits++;
      }
    }
    // Match in summary
    if (summaryLower.includes(concept)) {
      score += 20;
      semanticConceptHits++;
    }
  }

  if (semanticConceptHits > 0 && matchedConcept) {
    const capitalizedConcept = matchedConcept.charAt(0).toUpperCase() + matchedConcept.slice(1);
    matchReasons.push(`Concept match: ${capitalizedConcept}`);
  }

  // 4. Important Definitions & Key Points Match
  for (const def of definitions) {
    for (const token of tokens) {
      if (def.includes(token)) {
        score += 15;
      }
    }
  }
  for (const pt of keyPoints) {
    for (const token of tokens) {
      if (pt.includes(token)) {
        score += 12;
      }
    }
  }

  // 5. Summary & Description Match
  for (const token of tokens) {
    if (summaryLower.includes(token)) score += 10;
    if (descLower.includes(token)) score += 8;
  }

  // 6. Text Content Body Match
  let bodyHits = 0;
  for (const token of tokens) {
    if (textLower.includes(token)) {
      bodyHits++;
      score += 5;
    }
  }
  if (bodyHits > 0 && matchReasons.length === 0) {
    matchReasons.push("Mentioned in note text");
  }

  // Compute normalized match percentage (capped at 100%)
  const percentage = Math.min(100, Math.max(0, Math.round((score / 130) * 100)));

  // Best preview snippet
  const previewSource = summaryLower ? (note.summary || note.quickSummary) : (note.textContent || note.description || note.title);
  const snippet = extractContextSnippet(previewSource, [...tokens, ...expandedConcepts], 140);

  // Fallback match reason if score is above 0
  let primaryReason = matchReasons[0] || (score > 0 ? "Relevant note content" : "No direct match");
  if (matchedConcept && !primaryReason.startsWith("Concept match") && !primaryReason.startsWith("Exact Title")) {
    primaryReason = `Matched concept: ${matchedConcept.charAt(0).toUpperCase() + matchedConcept.slice(1)}`;
  }

  return {
    score,
    relevancePercent: percentage,
    matchReason: primaryReason,
    allReasons: matchReasons,
    matchedConcept,
    snippet
  };
}

/**
 * Filter, score, and rank a collection of notes based on hybrid search.
 */
export function hybridSearchNotes(notes = [], query = "", options = {}) {
  const trimmed = (query || "").trim();
  if (!trimmed) {
    // Return all notes sorted by createdAt
    return notes.map((note) => ({
      note,
      score: 100,
      relevancePercent: 100,
      matchReason: "Recent Note",
      snippet: extractContextSnippet(note.summary || note.description || note.textContent || "", [], 140)
    }));
  }

  const queryData = expandQueryConcepts(trimmed);

  const scored = [];
  for (const note of notes) {
    const analysis = scoreNoteRelevance(note, queryData);
    if (analysis.score > 0) {
      scored.push({
        note,
        ...analysis
      });
    }
  }

  // Sort by requested option
  const sortBy = options.sort || "relevance";
  if (sortBy === "likes") {
    scored.sort((a, b) => (b.note.likes?.length || 0) - (a.note.likes?.length || 0));
  } else if (sortBy === "newest") {
    scored.sort((a, b) => new Date(b.note.createdAt || 0) - new Date(a.note.createdAt || 0));
  } else {
    // Default: Relevance
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return new Date(b.note.createdAt || 0) - new Date(a.note.createdAt || 0);
    });
  }

  return scored;
}

/**
 * Find related notes for a specific target note based on conceptual and content overlap.
 */
export function findRelatedNotes(targetNote, allNotes = [], limit = 5) {
  if (!targetNote || !Array.isArray(allNotes)) return [];

  const targetId = String(targetNote._id);
  const targetTitleTokens = tokenize(targetNote.title || "");
  const targetKeywords = new Set([
    ...(Array.isArray(targetNote.keywords) ? targetNote.keywords : []),
    ...(Array.isArray(targetNote.importantTopics) ? targetNote.importantTopics : [])
  ].map((k) => String(k).toLowerCase().trim()).filter(Boolean));

  const targetDefs = Array.isArray(targetNote.importantDefinitions)
    ? targetNote.importantDefinitions.map((d) => String(d.term || "").toLowerCase()).filter(Boolean)
    : [];

  const candidates = [];

  for (const candidate of allNotes) {
    if (String(candidate._id) === targetId) continue;

    let overlapScore = 0;
    const sharedTopics = [];

    const candKeywords = [
      ...(Array.isArray(candidate.keywords) ? candidate.keywords : []),
      ...(Array.isArray(candidate.importantTopics) ? candidate.importantTopics : [])
    ].map((k) => String(k).toLowerCase().trim()).filter(Boolean);

    // 1. Shared keywords / topics (40% weight)
    for (const kw of candKeywords) {
      if (targetKeywords.has(kw)) {
        overlapScore += 30;
        if (!sharedTopics.includes(kw)) {
          sharedTopics.push(kw);
        }
      }
    }

    // 2. Shared definition terms (25% weight)
    const candDefs = Array.isArray(candidate.importantDefinitions)
      ? candidate.importantDefinitions.map((d) => String(d.term || "").toLowerCase()).filter(Boolean)
      : [];
    for (const term of candDefs) {
      if (targetDefs.includes(term)) {
        overlapScore += 20;
        if (!sharedTopics.includes(term)) {
          sharedTopics.push(term);
        }
      }
    }

    // 3. Title token overlap (25% weight)
    const candTitleTokens = tokenize(candidate.title || "");
    let titleOverlap = 0;
    for (const token of candTitleTokens) {
      if (targetTitleTokens.includes(token)) {
        titleOverlap++;
        overlapScore += 15;
      }
    }

    // 4. File type and category consistency (10% weight)
    if (candidate.fileType === targetNote.fileType) {
      overlapScore += 5;
    }

    if (overlapScore > 0) {
      const similarityPercent = Math.min(100, Math.round((overlapScore / 90) * 100));
      candidates.push({
        note: candidate,
        similarityScore: similarityPercent,
        sharedTopics: sharedTopics.slice(0, 4),
        recommendationReason: sharedTopics.length > 0
          ? `Shares concepts: ${sharedTopics.map((t) => t.charAt(0).toUpperCase() + t.slice(1)).join(", ")}`
          : titleOverlap > 0
          ? "Similar subject title"
          : "Related study material"
      });
    }
  }

  // Sort by similarity descending
  candidates.sort((a, b) => b.similarityScore - a.similarityScore);

  return candidates.slice(0, limit);
}
