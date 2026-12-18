/* ===== НАЛАШТУВАННЯ =====
 * SCRIPT_URL — адреса веб-застосунку Google Apps Script (закінчується на /exec).
 *   Порожній рядок = демо-режим: білет працює, але результати нікуди не надсилаються.
 * EXAM_ID — змініть для кожного нового потоку/групи, щоб студенти, які вже складали,
 *   могли пройти екзамен знову на тому самому пристрої.
 */
window.EXAM_CONFIG = {
  SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwUU7hYRLt70HvG-DzEFXmaAfPpZ7IVVXgTfbkt4m8nTDM1-KozUDIdaT9N0GuU_Hdl/exec",
  EXAM_ID: "fp-2026-bilet1",
  COLLEGE: "Фаховий коледж",            // підпис у шапці
  SUBJECT: "Фінанси підприємства"
};
