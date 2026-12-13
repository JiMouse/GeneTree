/**
 * Fields of the CanRisk and BOADICEA files, made to fit their specifications whatever was typed in the
 * pedigree (the drawing has no such limits: names of any length, ids from any imported file).
 *
 * CanRisk Pedigree Data v4 (https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/2749661185):
 *   FamID   at most 13 alphanumeric characters
 *   Name    a character string (no length given); columns separated by one TAB
 *   IndivID, FathID, MothID   at most 7 characters
 * CanRisk v1-v3 and the BOADICEA format before them: Name at most 8 characters, and columns that may be
 * separated by any whitespace, so a name never holds a space.
 */

const ID_MAX = 7;
const FAMID_MAX = 13;

/**
 * The id written for each person (IndivID, and FathID / MothID of the children): the person's own id
 * when it fits (1 to 7 characters, no whitespace), otherwise a free number. Same person, same id in
 * the whole file.
 * @returns Map name -> id
 */
export function exportIdMap(individuals) {
  const fits = (id) => typeof id === 'string' ? /^\S{1,7}$/.test(id) : (id !== undefined && id !== null && /^\S{1,7}$/.test(String(id)));
  const map = new Map(), used = new Set();
  for (const ind of individuals || []) {
    const id = String(ind.name);
    if (fits(id) && !used.has(id)) { map.set(ind.name, id); used.add(id); }
  }
  let next = 1;
  for (const ind of individuals || []) {
    if (map.has(ind.name)) continue;
    while (used.has(String(next))) next++;
    const id = String(next).slice(0, ID_MAX);
    map.set(ind.name, id); used.add(id);
  }
  return map;
}

/** FamID: letters and digits only, 13 at most; "1" when nothing is left. */
export function famIdField(familyId) {
  const clean = String(familyId ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]/g, '').slice(0, FAMID_MAX);
  return clean || '1';
}

/** Name: no whitespace (it would split the column), and cut to max characters when given. */
export function nameField(name, max) {
  const clean = String(name ?? '').trim().replace(/\s+/g, '_');
  return max ? clean.slice(0, max) : clean;
}
