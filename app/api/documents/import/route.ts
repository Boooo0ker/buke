import JSZip from "jszip";
import mammoth from "mammoth";

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_TEXT_LENGTH = 120_000;

type ImportedDocument = {
  filename: string;
  mimeType: string;
  extension: string;
  title: string;
  text: string;
  pageCount?: number;
  slideCount?: number;
};

type PdfParse = (
  data: Buffer
) => Promise<{
  text: string;
  numpages?: number;
}>;

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return Response.json({ error: "请选择要导入的文档。" }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return Response.json(
        { error: "文档不能超过 20MB，请压缩或拆分后再导入。" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const extension = getExtension(file.name);
    const imported = await parseDocument({
      buffer,
      filename: file.name,
      mimeType: file.type,
      extension
    });

    if (!imported.text.trim()) {
      return Response.json(
        { error: "没有从文档中识别到可用文本。" },
        { status: 422 }
      );
    }

    return Response.json({ document: imported });
  } catch (error) {
    const message = error instanceof Error ? error.message : "文档导入失败";
    return Response.json({ error: message }, { status: 500 });
  }
}

async function parseDocument(input: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  extension: string;
}): Promise<ImportedDocument> {
  const title = stripExtension(input.filename);

  if (input.extension === "pdf" || input.mimeType === "application/pdf") {
    const pdfParseModule = await import("pdf-parse");
    const parsePdf = (pdfParseModule.default ?? pdfParseModule) as PdfParse;
    const result = await parsePdf(input.buffer);
    return {
      filename: input.filename,
      mimeType: input.mimeType,
      extension: "pdf",
      title,
      text: normalizeText(result.text),
      pageCount: result.numpages
    };
  }

  if (
    input.extension === "docx" ||
    input.mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const result = await mammoth.extractRawText({ buffer: input.buffer });
    return {
      filename: input.filename,
      mimeType: input.mimeType,
      extension: "docx",
      title,
      text: normalizeText(result.value)
    };
  }

  if (
    input.extension === "pptx" ||
    input.mimeType ===
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  ) {
    const slides = await extractPptxSlides(input.buffer);
    return {
      filename: input.filename,
      mimeType: input.mimeType,
      extension: "pptx",
      title,
      text: normalizeText(
        slides
          .map((slide, index) => `第 ${index + 1} 页\n${slide}`)
          .join("\n\n")
      ),
      slideCount: slides.length
    };
  }

  if (input.extension === "doc" || input.extension === "ppt") {
    throw new Error("暂不支持旧版 .doc / .ppt，请另存为 .docx / .pptx 后导入。");
  }

  throw new Error("当前支持 PDF、DOCX 和 PPTX 文档。");
}

async function extractPptxSlides(buffer: Buffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(buffer);
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => getSlideNumber(a) - getSlideNumber(b));

  const slides = await Promise.all(
    slideFiles.map(async (name) => {
      const xml = await zip.files[name].async("text");
      const textRuns = [...xml.matchAll(/<a:t>(.*?)<\/a:t>/g)].map((match) =>
        decodeXmlEntities(match[1])
      );
      return textRuns.join("\n").trim();
    })
  );

  return slides.filter(Boolean);
}

function getSlideNumber(path: string): number {
  const match = path.match(/slide(\d+)\.xml$/);
  return match ? Number(match[1]) : 0;
}

function getExtension(filename: string): string {
  return filename.split(".").pop()?.toLowerCase() ?? "";
}

function stripExtension(filename: string): string {
  return filename.replace(/\.[^.]+$/, "");
}

function normalizeText(value: string): string {
  return value
    .replace(/\r/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_TEXT_LENGTH);
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}
