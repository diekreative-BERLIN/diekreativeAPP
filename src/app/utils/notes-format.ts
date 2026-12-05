/**
 * Formats notes text coming from ChurchTools (calendar "notes"/"Bemerkung").
 * ChurchTools stores these as Markdown-like text that may also contain raw HTML
 * such as `<br />`. This converts the commonly used elements to safe HTML:
 *
 *  - `<br>`, `<br/>`, `<br />`          -> line break
 *  - backslash at end of line / before a space (Markdown hard break) -> line break
 *  - new lines                           -> line break
 *  - **bold** / __bold__                 -> <strong>
 *  - *italic* / _italic_                 -> <em>
 *  - [text](https://link)                -> <a>
 *  - every other HTML tag is removed, the rest is escaped
 */
export function formatNotesToHtml(text: string | null | undefined): string {
  if (!text) {
    return '';
  }
  let s = String(text);

  // normalise line breaks and explicit <br> tags
  s = s.replace(/\r\n?/g, '\n');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  // block-level closing tags become line breaks, all other tags are dropped
  s = s.replace(/<\/(p|div|li|h[1-6])>/gi, '\n');
  s = s.replace(/<[^>]+>/g, '');

  // escape everything that is left
  s = s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  // Markdown hard line breaks: "\" at end of line or followed by whitespace
  s = s.replace(/\\[ \t]*(\n|$)/g, '\n');
  s = s.replace(/\\[ \t]+/g, '\n');
  // remaining escaped markdown characters (e.g. "\*") -> the character itself
  s = s.replace(/\\([\\`*_{}\[\]()#+\-.!])/g, '$1');

  // links [text](url) – only http(s) and mailto
  s = s.replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener">$1</a>');

  // bold and italic
  s = s.replace(/\*\*\s*([\s\S]+?)\s*\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_\n]+?)__/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\w)/g, '$1<em>$2</em>');
  s = s.replace(/(^|[^_\w])_([^_\n]+?)_(?!\w)/g, '$1<em>$2</em>');

  // tidy up whitespace around line breaks and convert them
  s = s.replace(/[ \t]*\n[ \t]*/g, '\n').trim();
  s = s.replace(/\n{3,}/g, '\n\n');
  return s.replace(/\n/g, '<br/>');
}

