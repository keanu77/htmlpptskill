// 另建範本副本，將本檔複製為 content.js。示範不需要外部素材或網路。
const meta = { title: '動作觀察練習', presenter: true };
const slides = [
  { type: 'question', q: '看一段跑步影片，你先看哪裡？', seconds: 8,
    notes: '讓聽眾先選一個位置。<br>下一頁請一位聽眾選題。' },
  { type: 'explore', title: '選一個部位，再看一次', seconds: 20,
    qr: 'https://example.com/course', qrLabel: '課程總覽',
    topics: [
      { label: '膝關節', question: '腳落地到離地之間，膝蓋怎麼動？', url: 'https://example.com/course/knee' },
      { label: '肩部', question: '左右擺臂的幅度有什麼不同？', url: 'https://example.com/course/shoulder' },
      { label: '踝關節', question: '在哪一格看見腳跟離地？', url: 'https://example.com/course/ankle' },
    ], notes: '先選一個部位。時間夠再換題，掃碼留給課後。' },
  { type: 'end', title: '下次帶著問題看影片', sub: '先描述看到的動作，再討論原因。', seconds: 12,
    qr: 'https://example.com/gallery', qrLabel: '作品集',
    qr2: 'https://example.com/source', qrLabel2: '原始碼',
    transcript: '今天你注意到了什麼？下次看影片，先選一個問題。謝謝大家。',
    captions: [
      { at: 0, zh: '今天你注意到了什麼？', en: 'What did you notice today?' },
      { at: 5, zh: '下次看影片，先選一個問題。', en: 'Next time, start with one question.' },
      { at: 10, zh: '謝謝大家。', en: 'Thank you.' },
    ], notes: '提問後停一下，指向兩個 QR。' },
];
module.exports = { meta, slides };
