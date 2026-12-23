import type { AyatItem, SurahStageMeta } from '../types/game';

export const JUZ_30_STAGES: SurahStageMeta[] = [
  { stage: 1, surahNumber: 114, nameLatin: 'An-Nas', nameArabic: 'النَّاس', meaningId: 'Manusia', ayatCount: 6, biome: 'senja', enemies: ['dog'], revelation: 'Makkiyah' },
  { stage: 2, surahNumber: 113, nameLatin: 'Al-Falaq', nameArabic: 'الْفَلَق', meaningId: 'Waktu Subuh', ayatCount: 5, biome: 'senja', enemies: ['dog', 'boar'], revelation: 'Makkiyah' },
  { stage: 3, surahNumber: 112, nameLatin: 'Al-Ikhlas', nameArabic: 'الْإِخْلَاص', meaningId: 'Ikhlas', ayatCount: 4, biome: 'senja', enemies: ['dog', 'boar'], revelation: 'Makkiyah' },
  { stage: 4, surahNumber: 111, nameLatin: 'Al-Lahab', nameArabic: 'الْمَسَد', meaningId: 'Gejolak Api', ayatCount: 5, biome: 'senja', enemies: ['dog', 'boar'], revelation: 'Makkiyah' },
  { stage: 5, surahNumber: 110, nameLatin: 'An-Nasr', nameArabic: 'النَّصْر', meaningId: 'Pertolongan', ayatCount: 3, biome: 'senja', enemies: ['dog', 'boar', 'bull'], revelation: 'Madaniyah' },
  { stage: 6, surahNumber: 109, nameLatin: 'Al-Kafirun', nameArabic: 'الْكَافِرُون', meaningId: 'Orang Kafir', ayatCount: 6, biome: 'senja', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 7, surahNumber: 108, nameLatin: 'Al-Kawthar', nameArabic: 'الْكَوْثَر', meaningId: 'Nikmat Berlimpah', ayatCount: 3, biome: 'senja', enemies: ['dog', 'bull'], revelation: 'Makkiyah' },
  { stage: 8, surahNumber: 107, nameLatin: "Al-Ma'un", nameArabic: 'الْمَاعُون', meaningId: 'Barang Berguna', ayatCount: 7, biome: 'senja', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },

  { stage: 9, surahNumber: 106, nameLatin: 'Quraysh', nameArabic: 'قُرَيْش', meaningId: 'Suku Quraisy', ayatCount: 4, biome: 'pasir', enemies: ['dog', 'boar'], revelation: 'Makkiyah' },
  { stage: 10, surahNumber: 105, nameLatin: 'Al-Fil', nameArabic: 'الْفِيل', meaningId: 'Gajah', ayatCount: 5, biome: 'pasir', enemies: ['boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 11, surahNumber: 104, nameLatin: 'Al-Humazah', nameArabic: 'الْهُمَزَة', meaningId: 'Pengumpat', ayatCount: 9, biome: 'pasir', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 12, surahNumber: 103, nameLatin: 'Al-Asr', nameArabic: 'الْعَصْر', meaningId: 'Masa', ayatCount: 3, biome: 'pasir', enemies: ['dog', 'bull'], revelation: 'Makkiyah' },
  { stage: 13, surahNumber: 102, nameLatin: 'At-Takathur', nameArabic: 'التَّكَاثُر', meaningId: 'Bermegah-Megahan', ayatCount: 8, biome: 'pasir', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 14, surahNumber: 101, nameLatin: "Al-Qari'ah", nameArabic: 'الْقَارِعَة', meaningId: 'Hari Kiamat', ayatCount: 11, biome: 'pasir', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 15, surahNumber: 100, nameLatin: "Al-'Adiyat", nameArabic: 'الْعَادِيَات', meaningId: 'Kuda Perang', ayatCount: 11, biome: 'pasir', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 16, surahNumber: 99, nameLatin: 'Az-Zalzalah', nameArabic: 'الزَّلْزَلَة', meaningId: 'Guncangan', ayatCount: 8, biome: 'pasir', enemies: ['boar', 'bull'], revelation: 'Madaniyah' },

  { stage: 17, surahNumber: 98, nameLatin: 'Al-Bayyinah', nameArabic: 'الْبَيِّنَة', meaningId: 'Pembuktian', ayatCount: 8, biome: 'zamrud', enemies: ['dog', 'boar', 'bull'], revelation: 'Madaniyah' },
  { stage: 18, surahNumber: 97, nameLatin: 'Al-Qadr', nameArabic: 'الْقَدْر', meaningId: 'Kemuliaan', ayatCount: 5, biome: 'zamrud', enemies: ['dog', 'bull'], revelation: 'Makkiyah' },
  { stage: 19, surahNumber: 96, nameLatin: "Al-'Alaq", nameArabic: 'الْعَلَق', meaningId: 'Segumpal Darah', ayatCount: 19, biome: 'zamrud', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 20, surahNumber: 95, nameLatin: 'At-Tin', nameArabic: 'التِّين', meaningId: 'Buah Tin', ayatCount: 8, biome: 'zamrud', enemies: ['dog', 'boar'], revelation: 'Makkiyah' },
  { stage: 21, surahNumber: 94, nameLatin: 'Ash-Sharh', nameArabic: 'الشَّرْح', meaningId: 'Melapangkan', ayatCount: 8, biome: 'zamrud', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 22, surahNumber: 93, nameLatin: 'Ad-Duha', nameArabic: 'الضُّحَى', meaningId: 'Waktu Duha', ayatCount: 11, biome: 'zamrud', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 23, surahNumber: 92, nameLatin: 'Al-Layl', nameArabic: 'اللَّيْل', meaningId: 'Malam', ayatCount: 21, biome: 'zamrud', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 24, surahNumber: 91, nameLatin: 'Ash-Shams', nameArabic: 'الشَّمْس', meaningId: 'Matahari', ayatCount: 15, biome: 'zamrud', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },

  { stage: 25, surahNumber: 90, nameLatin: 'Al-Balad', nameArabic: 'الْبَلَد', meaningId: 'Negeri', ayatCount: 20, biome: 'bintang', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 26, surahNumber: 89, nameLatin: 'Al-Fajr', nameArabic: 'الْفَجْر', meaningId: 'Fajar', ayatCount: 30, biome: 'bintang', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 27, surahNumber: 88, nameLatin: 'Al-Ghashiyah', nameArabic: 'الْغَاشِيَة', meaningId: 'Hari Pembalasan', ayatCount: 26, biome: 'bintang', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 28, surahNumber: 87, nameLatin: "Al-A'la", nameArabic: 'الْأَعْلَى', meaningId: 'Yang Paling Tinggi', ayatCount: 19, biome: 'bintang', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 29, surahNumber: 86, nameLatin: 'At-Tariq', nameArabic: 'الطَّارِق', meaningId: 'Yang Datang di Malam Hari', ayatCount: 17, biome: 'bintang', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 30, surahNumber: 85, nameLatin: 'Al-Buruj', nameArabic: 'الْبُرُوج', meaningId: 'Gugusan Bintang', ayatCount: 22, biome: 'bintang', enemies: ['boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 31, surahNumber: 84, nameLatin: 'Al-Inshiqaq', nameArabic: 'الْإِنْشِقَاق', meaningId: 'Terbelah', ayatCount: 25, biome: 'bintang', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 32, surahNumber: 83, nameLatin: 'Al-Mutaffifin', nameArabic: 'الْمُطَفِّفِين', meaningId: 'Orang-Orang Curang', ayatCount: 36, biome: 'bintang', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },

  { stage: 33, surahNumber: 82, nameLatin: 'Al-Infitar', nameArabic: 'الْإِنْفِطَار', meaningId: 'Terbelah', ayatCount: 19, biome: 'naga', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 34, surahNumber: 81, nameLatin: 'At-Takwir', nameArabic: 'التَّكْوِير', meaningId: 'Menggulung', ayatCount: 29, biome: 'naga', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 35, surahNumber: 80, nameLatin: "'Abasa", nameArabic: 'عَبَسَ', meaningId: 'Ia Bermuka Masam', ayatCount: 42, biome: 'naga', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 36, surahNumber: 79, nameLatin: "An-Nazi'at", nameArabic: 'النَّازِعَات', meaningId: 'Malaikat Pencabut', ayatCount: 46, biome: 'naga', enemies: ['dog', 'boar', 'bull'], revelation: 'Makkiyah' },
  { stage: 37, surahNumber: 78, nameLatin: 'An-Naba', nameArabic: 'النَّبَأ', meaningId: 'Berita Besar', ayatCount: 40, biome: 'naga', enemies: ['boar', 'bull', 'dragon'], hasBoss: true, revelation: 'Makkiyah' },
];

/**
 * Verified local offline bundle for immediate zero-latency play (An-Nas through Al-Asr).
 * Longer surahs load verbatim Uthmani Arabic, transliteration, and Indonesian translation
 * from api.alquran.cloud and cache persistently in localStorage.
 */
const LOCAL_VERIFIED_AYAT: Record<number, AyatItem[]> = {
  114: [
    { numberInSurah: 1, arabic: 'قُلْ أَعُوذُ بِرَبِّ النَّاسِ', transliteration: 'Qul a‘ūdzu birabbin-nās', translation: 'Katakanlah: "Aku berlindung kepada Tuhan (yang memelihara dan menguasai) manusia."' },
    { numberInSurah: 2, arabic: 'مَلِكِ النَّاسِ', transliteration: 'Malikin-nās', translation: 'Raja manusia.' },
    { numberInSurah: 3, arabic: 'إِلَٰهِ النَّاسِ', transliteration: 'Ilāhin-nās', translation: 'Sembahan manusia.' },
    { numberInSurah: 4, arabic: 'مِن شَرِّ الْوَسْوَاسِ الْخَنَّاسِ', transliteration: 'Min syarril-waswāsil-khannās', translation: 'Dari kejahatan (bisikan) setan yang bersembunyi.' },
    { numberInSurah: 5, arabic: 'الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ', transliteration: 'Alladzī yuwaswisu fī ṣudūrin-nās', translation: 'Yang membisikkan (kejahatan) ke dalam dada manusia.' },
    { numberInSurah: 6, arabic: 'مِنَ الْجِنَّةِ وَالنَّاسِ', transliteration: 'Minal-jinnati wan-nās', translation: 'Dari golongan jin dan manusia.' },
  ],
  113: [
    { numberInSurah: 1, arabic: 'قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ', transliteration: 'Qul a‘ūdzu birabbil-falaq', translation: 'Katakanlah: "Aku berlindung kepada Tuhan Yang Menguasai subuh."' },
    { numberInSurah: 2, arabic: 'مِن شَرِّ مَا خَلَقَ', transliteration: 'Min syarri mā khalaq', translation: 'Dari kejahatan makhluk-Nya.' },
    { numberInSurah: 3, arabic: 'وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ', transliteration: 'Wa min syarri ghāsiqin idzā waqab', translation: 'Dan dari kejahatan malam apabila telah gelap gulita.' },
    { numberInSurah: 4, arabic: 'وَمِن شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ', transliteration: 'Wa min syarrin-naffātsāti fil-‘uqad', translation: 'Dan dari kejahatan wanita-wanita tukang sihir yang menghembus pada buhul-buhul.' },
    { numberInSurah: 5, arabic: 'وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ', transliteration: 'Wa min syarri ḥāsidin idzā ḥasad', translation: 'Dan dari kejahatan pendengki bila ia dengki.' },
  ],
  112: [
    { numberInSurah: 1, arabic: 'قُلْ هُوَ اللَّهُ أَحَدٌ', transliteration: 'Qul huwallāhu aḥad', translation: 'Katakanlah: "Dialah Allah, Yang Maha Esa."' },
    { numberInSurah: 2, arabic: 'اللَّهُ الصَّمَدُ', transliteration: 'Allāhuṣ-ṣamad', translation: 'Allah adalah Tuhan yang bergantung kepada-Nya segala sesuatu.' },
    { numberInSurah: 3, arabic: 'لَمْ يَلِدْ وَلَمْ يُولَدْ', transliteration: 'Lam yalid wa lam yūlad', translation: 'Dia tiada beranak dan tidak pula diperanakkan.' },
    { numberInSurah: 4, arabic: 'وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ', transliteration: 'Wa lam yakun lahū kufuwan aḥad', translation: 'Dan tidak ada seorang pun yang setara dengan Dia.' },
  ],
  111: [
    { numberInSurah: 1, arabic: 'تَبَّتْ يَدَا أَبِي لَهَبٍ وَتَبَّ', transliteration: 'Tabbat yadā abī lahabin wa tabb', translation: 'Binasalah kedua tangan Abu Lahab dan sesungguhnya dia akan binasa.' },
    { numberInSurah: 2, arabic: 'مَا أَغْنَىٰ عَنْهُ مَالُهُ وَمَا كَسَبَ', transliteration: 'Mā aghnā ‘anhu māluhū wa mā kasab', translation: 'Tidaklah berfaedah kepadanya harta bendanya dan apa yang ia usahakan.' },
    { numberInSurah: 3, arabic: 'سَيَصْلَىٰ نَارًا ذَاتَ لَهَبٍ', transliteration: 'Sayaṣlā nāran dzāta lahab', translation: 'Kelak dia akan masuk ke dalam api yang bergejolak.' },
    { numberInSurah: 4, arabic: 'وَامْرَأَتُهُ حَمَّالَةَ الْحَطَبِ', transliteration: 'Wamra’atuhū ḥammālatal-ḥaṭab', translation: 'Dan (begitu pula) istrinya, pembawa kayu bakar.' },
    { numberInSurah: 5, arabic: 'فِي جِيدِهَا حَبْلٌ مِّن مَّسَدٍ', transliteration: 'Fī jīdihā ḥablun min masad', translation: 'Yang di lehernya ada tali dari sabut.' },
  ],
  110: [
    { numberInSurah: 1, arabic: 'إِذَا جَاءَ نَصْرُ اللَّهِ وَالْفَتْحُ', transliteration: 'Idzā jā’a naṣrullāhi wal-fatḥ', translation: 'Apabila telah datang pertolongan Allah dan kemenangan.' },
    { numberInSurah: 2, arabic: 'وَرَأَيْتَ النَّاسَ يَدْخُلُونَ فِي دِينِ اللَّهِ أَفْوَاجًا', transliteration: 'Wa ra’aitan-nāsa yadkhulūna fī dīnillāhi afwājā', translation: 'Dan kamu lihat manusia masuk agama Allah dengan berbondong-bondong.' },
    { numberInSurah: 3, arabic: 'فَسَبِّحْ بِحَمْدِ رَبِّكَ وَاسْتَغْفِرْهُ إِنَّهُ كَانَ تَوَّابًا', transliteration: 'Fasabbiḥ biḥamdi rabbika wastaghfirh, innahū kāna tawwābā', translation: 'Maka bertasbihlah dengan memuji Tuhanmu dan mohonlah ampun kepada-Nya. Sesungguhnya Dia adalah Maha Penerima taubat.' },
  ],
  109: [
    { numberInSurah: 1, arabic: 'قُلْ يَا أَيُّهَا الْكَافِرُونَ', transliteration: 'Qul yā ayyuhal-kāfirūn', translation: 'Katakanlah: "Hai orang-orang kafir."' },
    { numberInSurah: 2, arabic: 'لَا أَعْبُدُ مَا تَعْبُدُونَ', transliteration: 'Lā a‘budu mā ta‘budūn', translation: 'Aku tidak akan menyembah apa yang kamu sembah.' },
    { numberInSurah: 3, arabic: 'وَلَا أَنتُمْ عَابِدُونَ مَا أَعْبُدُ', transliteration: 'Wa lā antum ‘ābidūna mā a‘bud', translation: 'Dan kamu bukan penyembah Tuhan yang aku sembah.' },
    { numberInSurah: 4, arabic: 'وَلَا أَنَا عَابِدٌ مَّا عَبَدتُّمْ', transliteration: 'Wa lā ana ‘ābidun mā ‘abadtum', translation: 'Dan aku tidak pernah menjadi penyembah apa yang kamu sembah.' },
    { numberInSurah: 5, arabic: 'وَلَا أَنتُمْ عَابِدُونَ مَا أَعْبُدُ', transliteration: 'Wa lā antum ‘ābidūna mā a‘bud', translation: 'Dan kamu tidak pernah (pula) menjadi penyembah Tuhan yang aku sembah.' },
    { numberInSurah: 6, arabic: 'لَكُمْ دِينُكُمْ وَلِيَ دِينِ', transliteration: 'Lakum dīnukum wa liya dīn', translation: 'Untukmu agamamu, dan untukkulah, agamaku.' },
  ],
  108: [
    { numberInSurah: 1, arabic: 'إِنَّا أَعْطَيْنَاكَ الْكَوْثَرَ', transliteration: 'Innā a‘ṭainākal-kawtsar', translation: 'Sesungguhnya Kami telah memberikan kepadamu nikmat yang banyak.' },
    { numberInSurah: 2, arabic: 'فَصَلِّ لِرَبِّكَ وَانْحَرْ', transliteration: 'Faṣalli lirabbika wanḥar', translation: 'Maka dirikanlah salat karena Tuhanmu; dan berkurbanlah.' },
    { numberInSurah: 3, arabic: 'إِنَّ شَانِئَكَ هُوَ الْأَبْتَرُ', transliteration: 'Inna syāni’aka huwal-abtar', translation: 'Sesungguhnya orang-orang yang membenci kamu dialah yang terputus.' },
  ],
  107: [
    { numberInSurah: 1, arabic: 'أَرَأَيْتَ الَّذِي يُكَذِّبُ بِالدِّينِ', transliteration: 'Ara’aital-ladzī yukadzdzibu bid-dīn', translation: 'Tahukah kamu (orang) yang mendustakan agama?' },
    { numberInSurah: 2, arabic: 'فَذَٰلِكَ الَّذِي يَدُعُّ الْيَتِيمَ', transliteration: 'Fadzālikal-ladzī yadu‘‘ul-yatīm', translation: 'Itulah orang yang menghardik anak yatim.' },
    { numberInSurah: 3, arabic: 'وَلَا يَحُضُّ عَلَىٰ طَعَامِ الْمِسْكِينِ', transliteration: 'Wa lā yaḥuḍḍu ‘alā ṭa‘āmil-miskīn', translation: 'Dan tidak menganjurkan memberi makan orang miskin.' },
    { numberInSurah: 4, arabic: 'فَوَيْلٌ لِّلْمُصَلِّينَ', transliteration: 'Fawailun lil-muṣallīn', translation: 'Maka kecelakaanlah bagi orang-orang yang salat.' },
    { numberInSurah: 5, arabic: 'الَّذِينَ هُمْ عَن صَلَاتِهِمْ سَاهُونَ', transliteration: 'Alladzīna hum ‘an ṣalātihim sāhūn', translation: '(Yaitu) orang-orang yang lalai dari salatnya.' },
    { numberInSurah: 6, arabic: 'الَّذِينَ هُمْ يُرَاءُونَ', transliteration: 'Alladzīna hum yurā’ūn', translation: 'Orang-orang yang berbuat ria.' },
    { numberInSurah: 7, arabic: 'وَيَمْنَعُونَ الْمَاعُونَ', transliteration: 'Wa yamna‘ūnal-mā‘ūn', translation: 'Dan enggan (menolong dengan) barang berguna.' },
  ],
  106: [
    { numberInSurah: 1, arabic: 'لِإِيلَافِ قُرَيْشٍ', transliteration: 'Li’īlāfi quraisy', translation: 'Karena kebiasaan orang-orang Quraisy.' },
    { numberInSurah: 2, arabic: 'إِيلَافِهِمْ رِحْلَةَ الشِّتَاءِ وَالصَّيْفِ', transliteration: 'Īlāfihim riḥlatasy-syitā’i waṣ-ṣaif', translation: '(Yaitu) kebiasaan mereka bepergian pada musim dingin dan musim panas.' },
    { numberInSurah: 3, arabic: 'فَلْيَعْبُدُوا رَبَّ هَٰذَا الْبَيْتِ', transliteration: 'Falya‘budū rabba hādzal-bait', translation: 'Maka hendaklah mereka menyembah Tuhan Pemilik rumah ini (Ka’bah).' },
    { numberInSurah: 4, arabic: 'الَّذِي أَطْعَمَهُم مِّن جُوعٍ وَآمَنَهُم مِّنْ خَوْفٍ', transliteration: 'Alladzī aṭ‘amahum min jū‘in wa āmanahum min khauf', translation: 'Yang telah memberi makanan kepada mereka untuk menghilangkan lapar dan mengamankan mereka dari ketakutan.' },
  ],
  105: [
    { numberInSurah: 1, arabic: 'أَلَمْ تَرَ كَيْفَ فَعَلَ رَبُّكَ بِأَصْحَابِ الْفِيلِ', transliteration: 'Alam tara kaifa fa‘ala rabbuka bi’aṣḥābil-fīl', translation: 'Apakah kamu tidak memperhatikan bagaimana Tuhanmu telah bertindak terhadap tentara bergajah?' },
    { numberInSurah: 2, arabic: 'أَلَمْ يَجْعَلْ كَيْدَهُمْ فِي تَضْلِيلٍ', transliteration: 'Alam yaj‘al kaidahum fī taḍlīl', translation: 'Bukankah Dia telah menjadikan tipu daya mereka itu sia-sia?' },
    { numberInSurah: 3, arabic: 'وَأَرْسَلَ عَلَيْهِمْ طَيْرًا أَبَابِيلَ', transliteration: 'Wa arsala ‘alaihim ṭairan abābīl', translation: 'Dan Dia mengirimkan kepada mereka burung yang berbondong-bondong.' },
    { numberInSurah: 4, arabic: 'تَرْمِيهِم بِحِجَارَةٍ مِّن سِجِّيلٍ', transliteration: 'Tarmīhim biḥijāratin min sijjīl', translation: 'Yang melempari mereka dengan batu dari tanah yang terbakar.' },
    { numberInSurah: 5, arabic: 'فَجَعَلَهُمْ كَعَصْفٍ مَّأْكُولٍ', transliteration: 'Faja‘alahum ka‘aṣfin ma’kūl', translation: 'Lalu Dia menjadikan mereka seperti daun-daun yang dimakan (ulat).' },
  ],
  104: [
    { numberInSurah: 1, arabic: 'وَيْلٌ لِّكُلِّ هُمَزَةٍ لُّمَزَةٍ', transliteration: 'Wailun likulli humazatin lumazah', translation: 'Kecelakaanlah bagi setiap pengumpat lagi pencela.' },
    { numberInSurah: 2, arabic: 'الَّذِي جَمَعَ مَالًا وَعَدَّدَهُ', transliteration: 'Alladzī jama‘a mālan wa ‘addadah', translation: 'Yang mengumpulkan harta dan menghitung-hitung.' },
    { numberInSurah: 3, arabic: 'يَحْسَبُ أَنَّ مَالَهُ أَخْلَدَهُ', transliteration: 'Yaḥsabu anna mālahū akhladah', translation: 'Dia mengira bahwa hartanya itu dapat mengekalkannya.' },
    { numberInSurah: 4, arabic: 'كَلَّا لَيُنبَذَنَّ فِي الْحُطَمَةِ', transliteration: 'Kallā layunbadzanna fil-ḥuṭamah', translation: 'Sekali-kali tidak! Sesungguhnya dia benar-benar akan dilemparkan ke dalam Huthamah.' },
    { numberInSurah: 5, arabic: 'وَمَا أَدْرَاكَ مَا الْحُطَمَةُ', transliteration: 'Wa mā adrāka mal-ḥuṭamah', translation: 'Dan tahukah kamu apa Huthamah itu?' },
    { numberInSurah: 6, arabic: 'نَارُ اللَّهِ الْمُوقَدَةُ', transliteration: 'Nārullāhil-mūqadah', translation: '(Yaitu) api (yang disediakan) Allah yang dinyalakan.' },
    { numberInSurah: 7, arabic: 'الَّتِي تَطَّلِعُ عَلَى الْأَفْئِدَةِ', transliteration: 'Allatī taṭṭali‘u ‘alal-af’idah', translation: 'Yang (membakar) sampai ke hati.' },
    { numberInSurah: 8, arabic: 'إِنَّهَا عَلَيْهِم مُّؤْصَدَةٌ', transliteration: 'Innahā ‘alaihim mu’ṣadah', translation: 'Sesungguhnya api itu ditutup rapat atas mereka.' },
    { numberInSurah: 9, arabic: 'فِي عَمَدٍ مُّمَدَّدَةٍ', transliteration: 'Fī ‘amadin mumaddadah', translation: '(Sedang mereka itu) diikat pada tiang-tiang yang panjang.' },
  ],
  103: [
    { numberInSurah: 1, arabic: 'وَالْعَصْرِ', transliteration: 'Wal-‘aṣr', translation: 'Demi masa.' },
    { numberInSurah: 2, arabic: 'إِنَّ الْإِنسَانَ لَفِي خُسْرٍ', transliteration: 'Innal-insāna lafī khusr', translation: 'Sesungguhnya manusia itu benar-benar dalam kerugian.' },
    { numberInSurah: 3, arabic: 'إِلَّا الَّذِينَ آمَنُوا وَعَمِلُوا الصَّالِحَاتِ وَتَوَاصَوْا بِالْحَقِّ وَتَوَاصَوْا بِالصَّبْرِ', transliteration: 'Illal-ladzīna āmanū wa ‘amiluṣ-ṣāliḥāti wa tawāṣau bil-ḥaqqi wa tawāṣau biṣ-ṣabr', translation: 'Kecuali orang-orang yang beriman dan mengerjakan amal saleh dan nasihat-menasihati supaya menaati kebenaran dan nasihat-menasihati supaya menetapi kesabaran.' },
  ],
  78: [
    { numberInSurah: 1, arabic: 'عَمَّ يَتَسَاءَلُونَ', transliteration: '‘Amma yatasā’alūn', translation: 'Tentang apakah mereka saling bertanya-tanya?' },
    { numberInSurah: 2, arabic: 'عَنِ النَّبَإِ الْعَظِيمِ', transliteration: '‘Anin-naba’il-‘aẓīm', translation: 'Tentang berita yang besar.' },
    { numberInSurah: 3, arabic: 'الَّذِي هُمْ فِيهِ مُخْتَلِفُونَ', transliteration: 'Alladzī hum fīhi mukhtalifūn', translation: 'Yang mereka perselisihkan tentang ini.' },
    { numberInSurah: 4, arabic: 'كَلَّا سَيَعْلَمُونَ', transliteration: 'Kallā saya‘lamūn', translation: 'Sekali-kali tidak; kelak mereka akan mengetahui.' },
    { numberInSurah: 5, arabic: 'ثُمَّ كَلَّا سَيَعْلَمُونَ', transliteration: 'Tsumma kallā saya‘lamūn', translation: 'Kemudian sekali-kali tidak; kelak mereka mengetahui.' },
  ],
};

const CACHE_PREFIX = 'juz30_surah_cache_v1_';

export async function fetchSurahAyat(surahNumber: number): Promise<AyatItem[]> {
  // 1. Check local verified bundle first for instant offline load (complete surahs)
  const meta = JUZ_30_STAGES.find((s) => s.surahNumber === surahNumber);
  const local = LOCAL_VERIFIED_AYAT[surahNumber];
  if (local && meta && local.length === meta.ayatCount) {
    return local;
  }

  // 2. Check persistent browser cache
  try {
    const cached = localStorage.getItem(CACHE_PREFIX + surahNumber);
    if (cached) {
      const parsed = JSON.parse(cached) as AyatItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }

  // 3. Fetch authoritative verbatim Arabic + transliteration + Indonesian translation
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(
      `https://api.alquran.cloud/v1/surah/${surahNumber}/editions/quran-uthmani,en.transliteration,id.indonesian`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    if (res.ok) {
      const json = (await res.json()) as {
        data?: Array<{ ayahs: Array<{ numberInSurah: number; text: string }> }>;
      };
      if (json.data && json.data.length >= 3) {
        const arabicList = json.data[0].ayahs;
        const translitList = json.data[1].ayahs;
        const idList = json.data[2].ayahs;
        const items: AyatItem[] = arabicList.map((a, idx) => ({
          numberInSurah: a.numberInSurah,
          arabic: a.text.replace(/^بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\s*/, '').trim() || a.text,
          transliteration: translitList[idx]?.text ?? '',
          translation: idList[idx]?.text ?? '',
        }));
        try {
          localStorage.setItem(CACHE_PREFIX + surahNumber, JSON.stringify(items));
        } catch {
          // ignore quota error
        }
        return items;
      }
    }
  } catch {
    // fall through to offline fallback
  }

  // 4. Offline fallback if network is unreachable (use local partial or safe placeholder referencing physical mushaf)
  if (local && local.length > 0) return local;
  return [
    {
      numberInSurah: 1,
      arabic: meta?.nameArabic ?? 'الْقُرْآنُ الْكَرِيم',
      transliteration: `Surah ${meta?.nameLatin ?? ''} (${surahNumber})`,
      translation: 'Koneksi offline: silakan baca langsung dari mushaf lalu tekan Selesai Membaca.',
    },
  ];
}

export function getStageMeta(stage: number): SurahStageMeta {
  const idx = Math.max(0, Math.min(JUZ_30_STAGES.length - 1, stage - 1));
  return JUZ_30_STAGES[idx];
}

/**
 * Computes which weapon pedestals belong inside the side-scrolling level.
 * For short/medium surahs (<= 8 ayat), every single ayat gets a physical pedestal!
 * For long surahs (> 8 ayat), we keep ALL real ayat in the recitation sequence
 * grouped into crisp combat-paced pedestals (e.g. 6–8 checkpoints per stage)
 * so every stage stays exciting, brisk, and completable while still covering 100% of the surah's ayat!
 */
export interface AyatCheckpoint {
  index: number;
  startAyat: number; // 1-indexed inclusive
  endAyat: number;   // 1-indexed inclusive
  items: AyatItem[];
}

export function buildCheckpoints(ayatList: AyatItem[]): AyatCheckpoint[] {
  const total = ayatList.length;
  if (total <= 8) {
    return ayatList.map((item, i) => ({
      index: i,
      startAyat: item.numberInSurah,
      endAyat: item.numberInSurah,
      items: [item],
    }));
  }
  const targetGroups = total <= 16 ? 5 : total <= 28 ? 6 : 7;
  const chunkSize = Math.ceil(total / targetGroups);
  const checkpoints: AyatCheckpoint[] = [];
  for (let i = 0; i < total; i += chunkSize) {
    const slice = ayatList.slice(i, i + chunkSize);
    checkpoints.push({
      index: checkpoints.length,
      startAyat: slice[0].numberInSurah,
      endAyat: slice[slice.length - 1].numberInSurah,
      items: slice,
    });
  }
  return checkpoints;
}
