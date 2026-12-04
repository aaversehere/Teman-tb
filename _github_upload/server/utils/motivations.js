const MOTIVATION_POOL = {
  firstDay: [
    'Langkah pertama menuju kesembuhan sudah Anda ambil hari ini! Setiap tablet yang Anda minum adalah investasi untuk paru-paru yang sehat kembali.',
    'Selamat memulai perjuangan sembuh! TB Paru bisa sembuh total jika obat diminum teratur hingga tuntas.',
  ],
  streakHigh: [
    'Luar biasa! Konsistensi Anda minum obat tanpa terputus membuktikan tekad kuat Anda untuk sembuh tuntas. Teruskan semangat ini!',
    'Hebat sekali! Kedisiplinan Anda menjaga jadwal OAT membuat kuman TB semakin lemah dan risiko resistensi obat menjauh.',
    'Anda pejuang tangguh! Setiap hari yang Anda selesaikan dengan patuh membawa Anda semakin dekat dengan hasil BTA negatif dan bebas TB.',
  ],
  moderate: [
    'Bagus! Anda sudah minum obat hari ini. Tetap jaga rutinitas di jam yang sama setiap hari agar kesembuhan berjalan optimal.',
    'Terima kasih sudah peduli pada kesehatan diri sendiri dan keluarga di rumah. Satu hari lagi terlewati dengan baik!',
    'Terus melangkah maju! Minum obat secara teratur adalah kunci utama agar TB tidak kambuh lagi.',
  ],
  recovery: [
    'Tidak apa-apa pernah terlewat sebelumnya — yang terpenting hari ini Anda kembali bangkit dan minum obat! Jangan pernah menyerah, Anda pasti bisa sembuh.',
    'Setiap hari adalah kesempatan baru untuk lebih patuh. Yuk, pertahankan mulai hari ini demi napas yang lebih lega dan keluarga tercinta!',
  ],
};

/**
 * Return a contextual motivational message whenever a patient logs medication.
 */
export function pickMotivationMessage({ percentage, streak, takenCount, phase = 'intensif' }) {
  let pool = MOTIVATION_POOL.moderate;
  if (takenCount <= 1) {
    pool = MOTIVATION_POOL.firstDay;
  } else if (streak >= 5 || percentage >= 90) {
    pool = MOTIVATION_POOL.streakHigh;
  } else if (percentage < 80) {
    pool = MOTIVATION_POOL.recovery;
  }

  const index = (takenCount + streak + percentage) % pool.length;
  const phaseNote =
    phase === 'lanjutan'
      ? 'Anda sudah memasuki Fase Lanjutan — pertahankan hingga tuntas!'
      : 'Fase Intensif adalah fondasi penting kesembuhan Anda.';

  return {
    title: streak >= 5 ? `Hebat! Streak ${streak} Hari Berturut-turut` : 'Obat Hari Ini Tercatat!',
    message: pool[index],
    phaseNote,
    badge: percentage >= 95 ? 'Pejuang Patuh' : percentage >= 80 ? 'Konsisten' : 'Semangat Bangkit',
  };
}

export function getDailyQuote(seed = 0) {
  const quotes = [
    'TB Paru dapat disembuhkan total. Kuncinya sederhana: minum obat tepat waktu setiap hari hingga selesai.',
    'Menuntaskan pengobatan TB melindungi diri sendiri sekaligus orang-orang tersayang di rumah.',
    'Satu dosis hari ini adalah satu langkah lebih dekat menuju paru-paru yang bersih dan sehat.',
    'Jangan berhenti minum obat meski gejala batuk sudah berkurang — habiskan seluruh paket pengobatan sesuai anjuran petugas.',
  ];
  return quotes[Math.abs(seed) % quotes.length];
}
