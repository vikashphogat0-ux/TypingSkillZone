/**
 * Shared optional passage gates for future examination profiles.
 *
 * Place these fields under examinations.profile_configuration.timed_practice:
 * allowedFormats, minimumWords, minimumKeystrokes, requiredFontFamily.
 * AIIMS and AHC keep their dedicated rule adapters; this schema covers new
 * native profiles without adding another exam-specific branch to the API.
 */
export function validateConfiguredTimedPracticePassage(exam, content, format, formatterConfig) {
  let stored = exam?.profile_configuration ?? exam?.exam_profile_configuration ?? {};
  if (typeof stored === 'string') { try { stored = JSON.parse(stored); } catch { stored = {}; } }
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) stored = {};
  const config = stored.timed_practice ?? stored.timedPractice ?? stored.timed_practice_config ?? {};
  if (!config || typeof config !== 'object' || Array.isArray(config)) return null;
  const allowedFormats = config.allowedFormats ?? config.allowed_formats ?? config.passageFormats ?? config.passage_formats;
  if (Array.isArray(allowedFormats) && allowedFormats.length && !allowedFormats.map(String).includes(String(format).toLowerCase())) {
    return 'This timed-practice profile does not support the selected passage format.';
  }
  const text = String(content ?? '');
  const words = text.trim() ? text.trim().split(/\s+/u).length : 0;
  const keystrokes = Array.from(text).filter(char => !/\s/u.test(char)).length;
  const minimumWords = Number(config.minimumWords ?? config.minimum_words ?? config.minimumPassageWords ?? config.minimum_passage_words);
  if (Number.isFinite(minimumWords) && minimumWords > 0 && words < minimumWords) {
    return 'This timed-practice profile requires at least ' + minimumWords.toLocaleString('en-IN') + ' words; this passage has ' + words.toLocaleString('en-IN') + '.';
  }
  const minimumKeystrokes = Number(config.minimumKeystrokes ?? config.minimum_keystrokes ?? config.minimumPassageKeystrokes ?? config.minimum_passage_keystrokes);
  if (Number.isFinite(minimumKeystrokes) && minimumKeystrokes > 0 && keystrokes < minimumKeystrokes) {
    return 'This timed-practice profile requires at least ' + minimumKeystrokes.toLocaleString('en-IN') + ' keystrokes; this passage has ' + keystrokes.toLocaleString('en-IN') + '.';
  }
  const requiredFont = String(config.requiredFontFamily ?? config.required_font_family ?? '').trim().toLowerCase();
  if (requiredFont) {
    let formatter = formatterConfig;
    if (typeof formatter === 'string') { try { formatter = JSON.parse(formatter); } catch { formatter = {}; } }
    formatter = formatter && typeof formatter === 'object' ? formatter : {};
    const actualFont = String(formatter.fontFamily ?? formatter.font_family ?? '').trim().toLowerCase();
    if (actualFont !== requiredFont) return 'This timed-practice profile requires the ' + requiredFont + ' font.';
  }
  return null;
}
