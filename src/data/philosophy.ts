export type LanguageCode = 'en' | 'id';

export type SculptureKey =
  | 'hero'
  | 'p01'
  | 'p02'
  | 'p03'
  | 'p04'
  | 'p05'
  | 'p06'
  | 'p07'
  | 'p08'
  | 'p09'
  | 'p10';

export interface BilingualText {
  en: string;
  id: string;
}

export interface PhilosophyChapter {
  id: string;
  roman: string;
  index: string;
  title: string;
  titleId: string;
  description: BilingualText;
  rangeLabel: string;
  principleNumbers: string[];
  accentHex: string;
}

export interface PrincipleEntry {
  id: string;
  number: string;
  chapterId: string;
  chapterLabel: string;
  sculptureKey: Exclude<SculptureKey, 'hero'>;
  /** Indonesian principle title */
  titleId: string | null;
  /** English italic subtitle */
  subtitleEn: string | null;
  /** Underlying quality woven inside the ten-principle framework where relevant */
  underlyingQuality?: string;
  /** Full approved bilingual reflection paragraphs */
  reflection: {
    en: string[] | null;
    id: string[] | null;
  };
  /** Desktop alternating editorial placement matching visual reference */
  desktopAlign: 'text-left' | 'sculpture-left';
  accentHex: string;
}

export const PHILOSOPHY_HERO = {
  eyebrow: 'Philosophy',
  headlineLead: 'The Mind Behind',
  headlineEmphasis: 'the Work',
  tagline: {
    en: 'A perspective shaped along the way, continually questioned and refined through experience.',
    id: 'Sebuah perspektif yang terbentuk seiring perjalanan, terus dipertanyakan dan disempurnakan melalui pengalaman.',
  },
  supportingLabel: 'TEN PRINCIPLES',
};

export const PHILOSOPHY_PREFACE = {
  eyebrow: 'THE PREFACE',
  heading: 'The Thinking Behind the Work',
  paragraphs: {
    en: [
      'Work shows what a person does. The principles behind it offer a glimpse of how that person thinks and sees the world.',
      'Leadership, engineering, and innovation reveal different ways I work with people, build systems and explore possibilities. This page brings together some of the perspectives beneath those activities : what I pay attention to, how I approach uncertainty, how I weigh decisions and what I consider worth pursuing.',
      'These are personal reflections, not fixed rules or final conclusions. They remain open to questions, new experiences and a better understanding of things over time.',
    ],
    id: [
      'Pekerjaan memperlihatkan apa yang dilakukan seseorang. Prinsip yang mendasarinya memberikan gambaran tentang cara seseorang berpikir dan memandang dunia.',
      'Kepemimpinan, rekayasa dan inovasi memperlihatkan berbagai cara saya bekerja bersama orang lain, membangun sistem dan menjelajahi berbagai kemungkinan. Halaman ini menghimpun sejumlah cara pandang di balik hal-hal tersebut : apa yang saya perhatikan, bagaimana saya menghadapi ketidakpastian, mempertimbangkan keputusan dan menentukan sesuatu yang layak untuk diperjuangkan.',
      'Semua ini merupakan refleksi pribadi, bukan aturan tetap ataupun kesimpulan akhir. Pemikiran di dalamnya tetap terbuka untuk dipertanyakan, diperkaya oleh pengalaman baru dan disempurnakan seiring waktu.',
    ],
  },
};

export const PHILOSOPHY_CHAPTERS: PhilosophyChapter[] = [
  {
    id: 'understanding-existence',
    roman: 'I',
    index: '01',
    title: 'Understanding Existence',
    titleId: 'Memahami Keberadaan',
    description: {
      en: 'Understanding the world begins with recognizing how much there is to learn and how limited our perspective can be.',
      id: 'Memahami dunia dimulai dengan menyadari betapa banyak hal yang masih dapat dipelajari dan betapa terbatasnya sudut pandang manusia.',
    },
    rangeLabel: '01–03',
    principleNumbers: ['01', '02', '03'],
    accentHex: '#C7A2F2',
  },
  {
    id: 'finding-the-will-to-grow',
    roman: 'II',
    index: '02',
    title: 'Finding the Will to Grow',
    titleId: 'Menemukan Keinginan untuk Bertumbuh',
    description: {
      en: 'Growth is not always a straight path. It involves uncertainty the willingness to keep going and the ability to reconsider the way forward.',
      id: 'Pertumbuhan tidak selalu berjalan lurus. Di dalamnya terdapat ketidakpastian, kesediaan untuk melanjutkan langkah dan kemampuan mempertimbangkan kembali arah yang akan ditempuh.',
    },
    rangeLabel: '04–05',
    principleNumbers: ['04', '05'],
    accentHex: '#A66AE8',
  },
  {
    id: 'living-with-principles',
    roman: 'III',
    index: '03',
    title: 'Living with Principles',
    titleId: 'Menjalani Hidup dengan Prinsip',
    description: {
      en: 'The principles we hold become meaningful through how we understand, treat and take responsibility for others and ourselves.',
      id: 'Prinsip yang kita pegang menemukan maknanya melalui cara kita memahami, memperlakukan dan bertanggung jawab terhadap orang lain maupun diri sendiri.',
    },
    rangeLabel: '06–07',
    principleNumbers: ['06', '07'],
    accentHex: '#7027E8',
  },
  {
    id: 'thinking-and-creating-solutions',
    roman: 'IV',
    index: '04',
    title: 'Thinking and Creating Solutions',
    titleId: 'Berpikir dan Menciptakan Solusi',
    description: {
      en: 'Good decisions begin with understanding. Before reaching an answer there is value in examining the situation, considering different perspectives and recognizing what may still be missing.',
      id: 'Keputusan yang baik berawal dari pemahaman. Sebelum menemukan jawaban, ada nilai dalam memeriksa keadaan, mempertimbangkan sudut pandang yang berbeda dan menyadari hal-hal yang mungkin belum diketahui.',
    },
    rangeLabel: '08–09',
    principleNumbers: ['08', '09'],
    accentHex: '#9D4CEB',
  },
  {
    id: 'creating-continuity',
    roman: 'V',
    index: '05',
    title: 'Creating Continuity',
    titleId: 'Menciptakan Keberlanjutan',
    description: {
      en: 'What we do can extend beyond the present moment. The value of a contribution can also be found in what remains useful and what others can continue.',
      id: 'Apa yang kita lakukan dapat memberikan pengaruh melampaui waktu saat ini. Nilai sebuah kontribusi juga dapat terlihat dari sesuatu yang tetap bermanfaat dan dapat di lanjutkan oleh orang lain.',
    },
    rangeLabel: '10',
    principleNumbers: ['10'],
    accentHex: '#C13CEB',
  },
];

export const UNDERLYING_QUALITIES = [
  'Integrity',
  'Curiosity',
  'Learning',
  'Collaboration',
  'Adaptability',
] as const;

export const PHILOSOPHY_PRINCIPLES: PrincipleEntry[] = [
  {
    id: 'p-01',
    number: '01',
    chapterId: 'understanding-existence',
    chapterLabel: 'CHAPTER I',
    sculptureKey: 'p01',
    titleId: 'Semesta',
    subtitleEn: 'The Universe of Possibilities',
    underlyingQuality: 'Curiosity',
    reflection: {
      en: [
        'The universe reminds me of how much exists beyond what we currently understand. Every discovery adds to human knowledge yet often opens new questions that were not considered before. That is what makes exploring the unknown meaningful. Curiosity begins with recognizing the limits of what we know and remaining willing to look further. Not every possibility needs to be accepted immediately but neither should it be dismissed without consideration. Understanding something requires an open mind, careful thought and a willingness to keep learning.',
      ],
      id: [
        'Semesta mengingatkan saya bahwa masih begitu banyak hal di luar apa yang saat ini dapat kita pahami. Setiap penemuan menambah pengetahuan manusia tetapi sering kali juga membuka pertanyaan baru yang sebelumnya belum terpikirkan. Hal itulah yang membuat penjelajahan terhadap hal-hal yang belum diketahui menjadi berarti. Rasa ingin tahu dimulai dari kesadaran akan keterbatasan pengetahuan dan kesediaan untuk mencari pemahaman lebih jauh. Tidak setiap kemungkinan perlu langsung diterima tetapi juga tidak seharusnya ditolak tanpa pertimbangan. Memahami sesuatu membutuhkan pikiran yang terbuka, pemikiran yang cermat dan kesediaan untuk terus belajar.',
      ],
    },
    desktopAlign: 'text-left',
    accentHex: '#C7A2F2',
  },
  {
    id: 'p-02',
    number: '02',
    chapterId: 'understanding-existence',
    chapterLabel: 'CHAPTER I',
    sculptureKey: 'p02',
    titleId: 'Kehidupan',
    subtitleEn: 'How Experience Shapes Meaning',
    reflection: {
      en: [
        'Life takes shape through experiences, relationships, responsibilities, decisions and circumstances that are not always within our control. Everyone moves through a different set of experiences, so the meaning of life cannot be reduced to a single measure or defined in exactly the same way for everyone. What feels meaningful can also change over time. Priorities shift as we learn, encounter different people, take on responsibilities and see familiar situations from new perspectives. For me understanding life means remaining attentive to those changes and recognizing that the way I see things today does not have to be my final understanding.',
      ],
      id: [
        'Kehidupan terbentuk melalui pengalaman, hubungan, tanggung jawab, keputusan dan keadaan yang tidak selalu berada dalam kendali kita. Setiap orang menjalani pengalaman yang berbeda, sehingga makna kehidupan tidak dapat diukur dengan satu ukuran ataupun ditentukan dengan cara yang sama bagi semua orang. Hal-hal yang dianggap berarti juga dapat berubah seiring waktu. Prioritas bergeser ketika kita belajar, bertemu dengan berbagai orang, menerima tanggung jawab dan melihat keadaan yang sudah dikenal dari sudut pandang baru. Bagi saya pribadi memahami kehidupan berarti tetap memperhatikan perubahan tersebut dan menyadari bahwa cara pandang hari ini tidak harus menjadi pemahaman akhir.',
      ],
    },
    desktopAlign: 'sculpture-left',
    accentHex: '#A855F7',
  },
  {
    id: 'p-03',
    number: '03',
    chapterId: 'understanding-existence',
    chapterLabel: 'CHAPTER I',
    sculptureKey: 'p03',
    titleId: 'Kefanaan',
    subtitleEn: 'Living with the Limits of Time',
    reflection: {
      en: [
        'Nothing in life remains exactly the same. People grow older, relationships evolve, circumstances change and opportunities may not always remain available. Mortality is also part of this reality, even when it is difficult to think or talk about. Recognizing that time is limited can change how we give attention to the things that matter. Relationships, responsibilities, unfinished intentions and meaningful opportunities deserve consideration while they are still within reach. This is not about living in constant urgency but about understanding that not everything can be postponed indefinitely.',
      ],
      id: [
        'Tidak ada hal dalam kehidupan yang akan selalu berada dalam keadaan yang sama. Manusia bertambah usia, hubungan berkembang, keadaan berubah dan kesempatan tidak selalu tersedia selamanya. Kematian juga merupakan bagian dari kenyataan tersebut, meskipun tidak selalu mudah untuk dipikirkan ataupun dibicarakan. Menyadari bahwa waktu memiliki batas dapat mengubah cara kita memberikan perhatian kepada hal-hal yang penting. Hubungan dengan orang lain, tanggung jawab, niat yang belum terlaksana dan kesempatan yang berarti perlu dipertimbangkan selagi masih dapat dijangkau. Bukan berarti menjalani kehidupan dengan rasa terburu-buru tetapi memahami bahwa tidak semua hal dapat terus ditunda.',
      ],
    },
    desktopAlign: 'text-left',
    accentHex: '#8B5CF6',
  },
  {
    id: 'p-04',
    number: '04',
    chapterId: 'finding-the-will-to-grow',
    chapterLabel: 'CHAPTER II',
    sculptureKey: 'p04',
    titleId: 'Harapan',
    subtitleEn: 'Hope Beyond Present Circumstances',
    underlyingQuality: 'Learning',
    reflection: {
      en: [
        'Hope allows us to see possibilities beyond the circumstances we are currently facing. It does not promise a particular outcome or remove uncertainty but it leaves room for the possibility that things can change. Sometimes, hope takes the form of a long term ambition. At other times, it is simply the possibility of improving a situation, learning from what has happened or finding another way to move forward. Hope becomes meaningful when it gives direction to effort, rather than replacing the effort itself.',
      ],
      id: [
        'Harapan memberi ruang bagi kita untuk melihat berbagai kemungkinan di luar keadaan yang sedang dihadapi. Harapan tidak menjanjikan hasil tertentu ataupun menghilangkan ketidakpastian tetapi tetap membuka kemungkinan bahwa keadaan dapat berubah. Terkadang, harapan hadir dalam bentuk cita-cita jangka panjang. Pada kesempatan lain, harapan bisa sesederhana peluang untuk memperbaiki keadaan, mengambil pelajaran dari sesuatu yang telah terjadi atau menemukan cara lain untuk melangkah. Harapan menjadi berarti ketika memberikan arah bagi usaha yang dilakukan, bukan menggantikan usaha itu sendiri.',
      ],
    },
    desktopAlign: 'sculpture-left',
    accentHex: '#9D4CEB',
  },
  {
    id: 'p-05',
    number: '05',
    chapterId: 'finding-the-will-to-grow',
    chapterLabel: 'CHAPTER II',
    sculptureKey: 'p05',
    titleId: 'Keteguhan',
    subtitleEn: 'Moving Forward Through Difficulty',
    underlyingQuality: 'Adaptability',
    reflection: {
      en: [
        'Life does not always unfold under fair or predictable circumstances. Some difficulties arrive without explanation and not every experience can be understood immediately. Strength should not be measured by how much a person can endure nor should perseverance require pretending that nothing has been difficult. Sometimes, moving forward means taking another step. At other times, it means pausing, reconsidering a decision, changing direction or beginning again. Perseverance is not the same as refusing to change. A person can remain committed to what matters while adjusting the way forward. Difficulty alone does not guarantee growth : what matters is what we learn and the choices we make afterward.',
      ],
      id: [
        'Kehidupan tidak selalu berjalan dalam keadaan yang adil ataupun dapat diperkirakan. Ada kesulitan yang datang tanpa penjelasan dan tidak setiap pengalaman dapat langsung dipahami. Kekuatan tidak seharusnya diukur dari seberapa banyak seseorang mampu menanggung beban dan keteguhan juga tidak mengharuskan seseorang berpura-pura bahwa semuanya selalu mudah. Terkadang, melanjutkan langkah berarti mengambil satu langkah berikutnya. Pada kesempatan lain, hal itu berarti berhenti sejenak, mempertimbangkan ulang keputusan, mengubah arah atau memulai kembali. Keteguhan tidak sama dengan menolak perubahan. Seseorang tetap dapat berpegang pada hal yang dianggap penting sambil menyesuaikan cara untuk mencapainya. Kesulitan dengan sendirinya tidak menjamin pertumbuhan : hal yang penting adalah apa yang dipelajari dan pilihan yang diambil setelahnya.',
      ],
    },
    desktopAlign: 'text-left',
    accentHex: '#B663F2',
  },
  {
    id: 'p-06',
    number: '06',
    chapterId: 'living-with-principles',
    chapterLabel: 'CHAPTER III',
    sculptureKey: 'p06',
    titleId: 'Manusia',
    subtitleEn: 'Understanding People Beyond First Impressions',
    underlyingQuality: 'Integrity',
    reflection: {
      en: [
        'Every person carries a different background, set of experiences and way of seeing the world. What seems simple to one person may be difficult for another and there is often more to a situation than what can be seen at first. Values such as honesty, fairness and respect are easy to express but not always easy to uphold consistently. The distance between what people say and what they do can come from personal limitations or a lack of consistency. Sometimes, it is also maintained through excuses we make for ourselves. Understanding people means looking beyond a single judgment, listening before making assumptions and remembering that the same standards of honesty and respect should also apply to ourselves.',
      ],
      id: [
        'Setiap orang memiliki latar belakang, pengalaman dan cara pandang yang berbeda dalam melihat dunia. Sesuatu yang terasa sederhana bagi seseorang mungkin tidak mudah bagi orang lain dan sering kali ada lebih banyak hal di balik suatu keadaan daripada yang terlihat pada awalnya. Nilai seperti kejujuran, keadilan dan rasa hormat mudah untuk diucapkan tetapi tidak selalu mudah untuk dijalankan secara konsisten. Jarak antara perkataan dan tindakan dapat muncul karena keterbatasan pribadi ataupun ketidakkonsistenan. Terkadang, hal itu juga dipertahankan melalui berbagai pembenaran yang dibuat untuk diri sendiri. Memahami manusia berarti melihat seseorang lebih dari satu penilaian, bersedia mendengarkan sebelum berasumsi dan menyadari bahwa standar kejujuran serta rasa hormat yang sama juga perlu diterapkan kepada diri sendiri.',
      ],
    },
    desktopAlign: 'sculpture-left',
    accentHex: '#7027E8',
  },
  {
    id: 'p-07',
    number: '07',
    chapterId: 'living-with-principles',
    chapterLabel: 'CHAPTER III',
    sculptureKey: 'p07',
    titleId: 'Tanggung Jawab',
    subtitleEn: 'Taking Responsibility for Actions and Consequences',
    reflection: {
      en: [
        'Every decision and action can affect more than the person who makes it. It can influence other people, shared responsibilities the quality of work, and the trust that has been given. Recognizing these effects is an important part of taking responsibility. Responsibility means following through on commitments, acting consistently with the values we claim to hold, being honest about our limitations and acknowledging when something has not gone as expected. It also means being willing to address the consequences of our decisions instead of leaving others to carry them. No one gets everything right but the willingness to acknowledge mistakes, make necessary improvements and act with greater care is what gives responsibility its meaning.',
      ],
      id: [
        'Setiap keputusan dan tindakan dapat memberikan dampak yang lebih luas daripada hanya kepada orang yang mengambilnya. Pengaruhnya dapat dirasakan oleh orang lain, memengaruhi tanggung jawab bersama, kualitas pekerjaan, maupun kepercayaan yang telah diberikan. Menyadari berbagai pengaruh tersebut merupakan bagian penting dari tanggung jawab. Tanggung jawab berarti memenuhi komitmen, menjaga keselarasan antara nilai yang di yakini dan tindakan yang dilakukan, bersikap jujur mengenai keterbatasan serta mengakui ketika sesuatu tidak berjalan sesuai harapan. Tanggung jawab juga berarti bersedia menghadapi konsekuensi dari keputusan sendiri bukan membiarkan orang lain menanggungnya. Tidak ada manusia yang selalu melakukan semuanya dengan benar, tetapi kesediaan untuk mengakui kesalahan, melakukan perbaikan dan bertindak lebih hati-hati memberikan makna pada tanggung jawab.',
      ],
    },
    desktopAlign: 'text-left',
    accentHex: '#9333EA',
  },
  {
    id: 'p-08',
    number: '08',
    chapterId: 'thinking-and-creating-solutions',
    chapterLabel: 'CHAPTER IV',
    sculptureKey: 'p08',
    titleId: 'Kebijaksanaan',
    subtitleEn: 'Seeing the Whole Before Deciding',
    underlyingQuality: 'Collaboration',
    reflection: {
      en: [
        'Having information does not always mean understanding a situation. The same issue can look different when viewed in another context and a decision that once seemed reasonable may need to be reconsidered as new details or perspectives emerge. Good judgment requires looking beyond the information immediately available, considering different viewpoints and understanding the possible consequences of a decision. It also means recognizing personal limitations and remaining willing to learn from others. Wisdom is not about having an answer for everything, but knowing when to act, when to reconsider and when there is still more to understand.',
      ],
      id: [
        'Memiliki informasi tidak selalu berarti memahami suatu keadaan. Persoalan yang sama dapat terlihat berbeda ketika di pandang dari konteks yang lain dan keputusan yang sebelumnya terasa masuk akal mungkin perlu dipertimbangkan kembali ketika informasi atau sudut pandang baru mulai terlihat. Pertimbangan yang baik membutuhkan kemampuan untuk melihat lebih jauh dari informasi yang langsung tersedia, mempertimbangkan berbagai sudut pandang, serta memahami kemungkinan konsekuensi dari sebuah keputusan. Hal ini juga berarti menyadari keterbatasan diri dan tetap bersedia belajar dari orang lain. Kebijaksanaan bukan tentang memiliki jawaban untuk segala hal, melainkan memahami kapan harus bertindak, kapan perlu mempertimbangkan ulang dan kapan masih ada hal yang perlu dipahami.',
      ],
    },
    desktopAlign: 'sculpture-left',
    accentHex: '#843CE8',
  },
  {
    id: 'p-09',
    number: '09',
    chapterId: 'thinking-and-creating-solutions',
    chapterLabel: 'CHAPTER IV',
    sculptureKey: 'p09',
    titleId: 'Pemecahan Masalah',
    subtitleEn: 'Understanding Problems Before Solving Them',
    reflection: {
      en: [
        'A problem is not always as simple as it first appears. What can be seen on the surface may only be part of a larger situation and addressing what is visible without understanding its cause can leave the underlying issue unresolved. Finding a solution begins with identifying what actually needs attention, examining available information, questioning assumptions and considering the conditions involved. Innovation can be part of this process but a solution does not need to be completely new to be valuable. What matters is whether it addresses the actual problem, works in its intended context and remains open to evaluation and improvement.',
      ],
      id: [
        'Sebuah masalah tidak sesederhana yang terlihat pada awalnya. Hal yang tampak di permukaan mungkin hanya sebagian dari keadaan yang lebih luas. Menangani sesuatu yang terlihat tanpa memahami penyebabnya dapat membuat persoalan utama tetap belum terselesaikan. Mencari solusi dimulai dengan mengenali hal yang sebenarnya perlu ditangani, memeriksa informasi yang tersedia, mempertanyakan berbagai asumsi serta mempertimbangkan kondisi yang ada. Inovasi dapat menjadi bagian dari proses ini tetapi sebuah solusi tidak sepenuhnya baru hanya untuk memiliki nilai. Hal yang penting adalah kemampuannya dalam menjawab persoalan yang sebenarnya, bekerja sesuai konteks penerapannya serta tetap terbuka untuk dievaluasi dan disempurnakan.',
      ],
    },
    desktopAlign: 'text-left',
    accentHex: '#C13CEB',
  },
  {
    id: 'p-10',
    number: '10',
    chapterId: 'creating-continuity',
    chapterLabel: 'CHAPTER V',
    sculptureKey: 'p10',
    titleId: 'Warisan',
    subtitleEn: 'The Impact That Remains',
    reflection: {
      en: [
        "The impact of a person's work does not always end when the work itself is completed. Knowledge shared, systems developed, opportunities created and the way people are treated can continue to influence what happens afterward. A lasting contribution does not have to be widely recognized. It can take the form of a process made better an idea that helps someone move forward or an improvement that remains useful even when its creator is no longer involved. What matters is not only what is accomplished but also what remains meaningful and gives others something worthwhile to carry forward.",
      ],
      id: [
        'Dampak dari pekerjaan seseorang tidak berakhir ketika pekerjaan itu selesai. Pengetahuan yang dibagikan, sistem yang dikembangkan, kesempatan yang diciptakan serta cara orang lain diperlakukan dapat terus memengaruhi hal-hal yang terjadi setelahnya. Kontribusi yang bertahan lama tidak harus dikenal oleh banyak orang. Bentuknya dapat berupa proses yang menjadi lebih baik, gagasan yang membantu seseorang melangkah maju ataupun perbaikan yang tetap bermanfaat meskipun orang yang memulainya sudah tidak lagi terlibat. Hal yang penting bukan hanya apa yang berhasil dicapai tetapi juga apa yang tetap berarti dan memberikan sesuatu yang bermanfaat untuk dilanjutkan oleh orang lain.',
      ],
    },
    desktopAlign: 'sculpture-left',
    accentHex: '#C7A2F2',
  },
];

export const PHILOSOPHY_CLOSING = {
  eyebrow: 'CLOSING REFLECTION',
  heading: 'A Direction Not a Final Destination',
  paragraphs: {
    en: [
      'These ten principles are not a statement that I have everything figured out. They are a direction I want to keep returning to : remaining curious, continuing to learn, treating people with fairness and respect, acting with integrity, adapting when circumstances change and taking responsibility for my choices.',
      'Living by them is not always straightforward. They will be tested by real decisions, changing circumstances and the people I encounter. Some may become clearer with experience, while others may need to be reconsidered. That is part of why they matter to me : they are not meant to remain untouched but to keep developing as I do.',
    ],
    id: [
      'Kesepuluh prinsip ini bukan pernyataan bahwa saya sudah memahami segala hal. Semuanya merupakan arah yang ingin terus saya pegang : menjaga rasa ingin tahu, terus belajar, memperlakukan orang lain dengan adil dan penuh rasa hormat, bertindak dengan integritas, menyesuaikan diri ketika keadaan berubah serta bertanggung jawab atas pilihan yang diambil.',
      'Menjalani semua prinsip tersebut tidak mudah. Semuanya akan diuji melalui keputusan nyata, keadaan yang terus berubah dan orang-orang yang saya temui. Sebagiannya mungkin menjadi lebih jelas seiring bertambahnya pengalaman, sementara yang lain mungkin perlu dipertimbangkan kembali. Itulah salah satu alasan mengapa prinsip-prinsip ini berarti bagi saya : semuanya tidak dimaksudkan untuk tetap sama tanpa perubahan tetapi terus berkembang seiring perjalanan saya.',
    ],
  },
};

export const MANUSCRIPT_PENDING_COPY = {
  en: {
    titlePending: 'Title awaiting approved manuscript',
    subtitlePending: 'English subtitle pending source manuscript',
    reflectionLabel: 'REFLECTION',
    reflectionPending:
      'The approved English reflection text for this principle will appear here verbatim once the full bilingual manuscript is supplied.',
    previousLabel: 'PREVIOUS PRINCIPLE',
    nextLabel: 'NEXT PRINCIPLE',
  },
  id: {
    titlePending: 'Judul menunggu naskah yang disetujui',
    subtitlePending: 'Subjudul Inggris menunggu naskah sumber',
    reflectionLabel: 'REFLEKSI',
    reflectionPending:
      'Teks refleksi Bahasa Indonesia yang telah disetujui untuk prinsip ini akan ditampilkan secara utuh setelah naskah dwibahasa lengkap tersedia.',
    previousLabel: 'PRINSIP SEBELUMNYA',
    nextLabel: 'PRINSIP BERIKUTNYA',
  },
};
