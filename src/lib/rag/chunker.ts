import matter from "gray-matter";

export interface Chunk {
  content: string;
  metadata: {
    type: string;
    tags: string[];
    heading: string;
    source_file: string;
    [key: string]: unknown;
  };
}

const MAX_CHUNK_SIZE = 800;
const OVERLAP = 100;

/**
 * Split a markdown file into chunks by heading boundaries,
 * then enforce a max size with overlap. Each chunk retains
 * the frontmatter metadata plus its heading context.
 */
export function chunkMarkdown(
  fileContent: string,
  sourceFile: string
): Chunk[] {
  const { data: frontmatter, content } = matter(fileContent);
  const baseMeta = {
    type: frontmatter.type || "unknown",
    tags: frontmatter.tags || [],
    source_file: sourceFile,
  };

  // Split on ## headings (keep the heading with the section)
  const sections = splitByHeadings(content);

  const chunks: Chunk[] = [];
  for (const section of sections) {
    const heading = extractHeading(section);
    const text = section.trim();
    if (!text || isOnlyComments(text)) continue;

    if (text.length <= MAX_CHUNK_SIZE) {
      chunks.push({
        content: text,
        metadata: { ...baseMeta, heading },
      });
    } else {
      // Split long sections by paragraphs with overlap
      const subChunks = splitWithOverlap(text, MAX_CHUNK_SIZE, OVERLAP);
      for (const sub of subChunks) {
        chunks.push({
          content: sub,
          metadata: { ...baseMeta, heading },
        });
      }
    }
  }

  return chunks;
}

function splitByHeadings(content: string): string[] {
  const parts = content.split(/(?=^## )/m);
  return parts.filter((p) => p.trim().length > 0);
}

function extractHeading(section: string): string {
  const match = section.match(/^#{1,3}\s+(.+)$/m);
  return match ? match[1].trim() : "Introduction";
}

function isOnlyComments(text: string): boolean {
  const stripped = text
    .replace(/^#{1,6}\s+.+$/gm, "") // remove headings
    .replace(/<!--[\s\S]*?-->/g, "") // remove HTML comments
    .trim();
  return stripped.length === 0;
}

function splitWithOverlap(
  text: string,
  maxSize: number,
  overlap: number
): string[] {
  const paragraphs = text.split(/\n\n+/);
  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    if (current.length + para.length + 2 > maxSize && current.length > 0) {
      chunks.push(current.trim());
      // Keep the tail as overlap for context continuity
      const tail = current.slice(-overlap);
      current = tail + "\n\n" + para;
    } else {
      current = current ? current + "\n\n" + para : para;
    }
  }

  if (current.trim().length > 0) {
    chunks.push(current.trim());
  }

  return chunks;
}
