import { Noto_Sans_Tamil, Poppins } from "next/font/google";

// ADR-270: fonts are self-hosted at build time, so no request goes to Google when a page loads.
// Each font sets a CSS variable on <html>; tokens.css puts them first in --font-display and --font-ui.
// Poppins draws both headings and interface text. It is a static family, so each weight is its own file:
// 400, 500, 600 and 700, plus italic for the copper emphasis word.
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-poppins",
});

// Tamil is not preloaded: it downloads only on a page that shows Tamil text.
const notoSansTamil = Noto_Sans_Tamil({
  subsets: ["tamil"],
  display: "swap",
  preload: false,
  variable: "--font-noto-sans-tamil",
});

/** Class names for <html> that define the two font variables. */
export const fontVariables = [poppins.variable, notoSansTamil.variable].join(" ");
