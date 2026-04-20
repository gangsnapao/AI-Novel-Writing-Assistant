import * as OpenCC from "opencc-js";

const hkToCnConverter = OpenCC.Converter({ from: "hk", to: "cn" });
const twToCnConverter = OpenCC.Converter({ from: "tw", to: "cn" });

export interface ChineseScriptNormalizationResult {
  content: string;
  converted: boolean;
}

export function normalizeToSimplifiedChinese(content: string): ChineseScriptNormalizationResult {
  if (!content.trim()) {
    return {
      content,
      converted: false,
    };
  }

  const normalizedLineEndings = content.replace(/\r\n?/g, "\n");
  const converted = twToCnConverter(hkToCnConverter(normalizedLineEndings));

  return {
    content: converted,
    converted: converted !== normalizedLineEndings,
  };
}
