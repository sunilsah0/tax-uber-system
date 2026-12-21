export default {
  serverExternalPackages: ["imapflow", "mailparser", "tesseract.js", "sharp"],
  outputFileTracingIncludes: { "/api/**/*": ["./tessdata/**", "./node_modules/tesseract.js/**", "./node_modules/tesseract.js-core/**"] },
};
