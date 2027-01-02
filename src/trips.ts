import type { Lang } from './i18n'
import COUNTRIES from './countries.json'

export type Kind = 'city' | 'coast' | 'nature' | 'shopping'
type Names = Record<Lang, string>

export type Destination = { photo?: string; id: string; kind: Kind; tone: string; name: Names; country: Names; spots?: Names; aliases?: string[] }

const n = (en: string, kk: string, ru: string, ar: string): Names => ({ en, kk, ru, ar })
const egypt = n('Egypt', 'Мысыр', 'Египет', 'مصر')

export const DESTINATIONS: Destination[] = [
  { id: 'cairo', photo: '/cairo/skyline.jpg', kind: 'city', tone: '#12302F', name: n('Cairo', 'Каир', 'Каир', 'القاهرة'), country: egypt },
  { id: 'dahab', photo: '/places/dahab.jpg', kind: 'coast', tone: '#0F2426', name: n('Dahab', 'Дахаб', 'Дахаб', 'دهب'), country: egypt },
  { id: 'luxor', photo: '/places/luxor.jpg', kind: 'city', tone: '#16302E', name: n('Luxor', 'Луксор', 'Луксор', 'الأقصر'), country: egypt },
  { id: 'aswan', photo: '/places/aswan.jpg', kind: 'city', tone: '#1B3A38', name: n('Aswan', 'Асуан', 'Асуан', 'أسوان'), country: egypt },
  { id: 'alexandria', photo: '/alexandria/qaitbay.jpg', kind: 'coast', tone: '#12302F', name: n('Alexandria', 'Александрия', 'Александрия', 'الإسكندرية'), country: egypt },
  { id: 'sharm', photo: '/sharm/naama.jpg', kind: 'coast', tone: '#16302E', name: n('Sharm El Sheikh', 'Шарм-эш-Шейх', 'Шарм-эш-Шейх', 'شرم الشيخ'), country: egypt },
  { id: 'hurghada', photo: '/places/hurghada.jpg', kind: 'coast', tone: '#1B3A38', name: n('Hurghada', 'Хургада', 'Хургада', 'الغردقة'), country: egypt },
  { id: 'siwa', photo: '/siwa/salt.jpg', kind: 'nature', tone: '#12302F', name: n('Siwa Oasis', 'Сива оазисі', 'Оазис Сива', 'واحة سيوة'), country: egypt },
  { id: 'zayed', photo: '/places/zayed.jpg', kind: 'shopping', tone: '#1F2A24', name: n('Sheikh Zayed City', 'Шейх Зайед', 'Шейх-Зайед', 'مدينة الشيخ زايد'), country: egypt, spots: n('Arkan Plaza · Galleria40 · Capital Business Park', 'Arkan Plaza · Galleria40 · Capital Business Park', 'Arkan Plaza · Galleria40 · Capital Business Park', 'أركان بلازا · جاليريا 40 · كابيتال بيزنس بارك'), aliases: ['زايد'] },
  { id: 'fifth', photo: '/places/fifth.jpg', kind: 'shopping', tone: '#1F2A24', name: n('5th Settlement', 'Бесінші қоныс', 'Пятое поселение', 'التجمع الخامس'), country: egypt, spots: n('Point 90 · 5A by The Waterway · District 5', 'Point 90 · 5A by The Waterway · District 5', 'Point 90 · 5A by The Waterway · District 5', 'بوينت 90 · 5A باي ذا ووتر واي · ديستريكت 5'), aliases: ['fifth settlement', 'new cairo', 'tagamoa', 'tagamo3', 'القاهرة الجديدة'] },
]

export type Filter = Kind | 'all'

export function findDestinations(query: string, kind: Filter) {
  const q = query.trim().toLocaleLowerCase()
  return DESTINATIONS.filter((place) => (kind === 'all' || place.kind === kind)
    && (!q || [...Object.values(place.name), ...Object.values(place.country), ...Object.values(place.spots ?? {}), ...(place.aliases ?? [])].some((word) => word.toLocaleLowerCase().includes(q))))
}

export function monthNames(lang: Lang) {
  const format = new Intl.DateTimeFormat(lang, { month: 'long', timeZone: 'UTC' })
  return Array.from({ length: 12 }, (_, i) => format.format(new Date(Date.UTC(2027, i, 1))))
}

export const CAIRO_PHOTOS = [
  { src: '/cairo/skyline.jpg', caption: n("Cairo from above", "Каирдің жоғарыдан көрінісі", "Каир сверху", 'القاهرة من الأعلى'), artist: "Wael El Sisi", license: "CC BY-SA 3.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0", source: "https://commons.wikimedia.org/wiki/File:Cairo_From_Tower_(cropped).jpg" },
  { src: '/cairo/citadel.jpg', caption: n("Cairo Citadel", "Каир қамалы", "Каирская цитадель", 'قلعة صلاح الدين'), artist: "Ahmed Al.Badawy from Cairo, Egypt", license: "CC BY-SA 2.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0", source: "https://commons.wikimedia.org/wiki/File:Flickr_-_HuTect_ShOts_-_Citadel_of_Salah_El.Din_and_Masjid_Muhammad_Ali_%D9%82%D9%84%D8%B9%D8%A9_%D8%B5%D9%84%D8%A7%D8%AD_%D8%A7%D9%84%D8%AF%D9%8A%D9%86_%D8%A7%D9%84%D8%A3%D9%8A%D9%88%D8%A8%D9%8A_%D9%88%D9%85%D8%B3%D8%AC%D8%AF_%D9%85%D8%AD%D9%85%D8%AF_%D8%B9%D9%84%D9%8A_-_Cairo_-_Egypt_-_17_04_2010_(4).jpg" },
  { src: '/cairo/khan.jpg', caption: n("Khan el-Khalili", "Хан әл-Халили", "Хан эль-Халили", 'خان الخليلي'), artist: "Heba otefy", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:%D8%AE%D8%A7%D9%86_%D8%A7%D9%84%D8%AE%D9%84%D9%8A%D9%84%D9%8A_1.jpg" },
  { src: '/cairo/giza.jpg', caption: n("Pyramids of Giza, near Cairo", "Каир маңындағы Гиза пирамидалары", "Пирамиды Гизы рядом с Каиром", 'أهرامات الجيزة قرب القاهرة'), artist: "KennyOMG", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Pyramids_of_the_Giza_Necropolis.jpg" },
]

export const SIWA_PHOTOS = [
  { src: '/siwa/oasis.jpg', caption: n("Morning in Siwa Oasis", "Сива оазисіндегі таң", "Утро в оазисе Сива", "الصباح في واحة سيوة"), artist: "Adelbayoumi", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:%D9%8A%D9%88%D9%85_%D8%AC%D8%AF%D9%8A%D8%AF.jpg" },
  { src: '/siwa/shali.jpg', caption: n("Shali Fortress", "Шали бекінісі", "Крепость Шали", "قلعة شالي"), artist: "ولاء", license: "Public domain", licenseUrl: "", source: "https://commons.wikimedia.org/wiki/File:Shali_Fortress11.jpg" },
  { src: '/siwa/salt.jpg', caption: n("Siwa salt pools", "Сива тұзды көлдері", "Соляные бассейны Сивы", "بحيرات الملح في سيوة"), artist: "Marsupium", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0", source: "https://commons.wikimedia.org/wiki/File:Siwa_salt_pools_18.jpg" },
  { src: '/siwa/dunes.jpg', caption: n("Dunes of the Great Sand Sea", "Ұлы құм теңізінің шағылдары", "Дюны Великого песчаного моря", "كثبان بحر الرمال الأعظم"), artist: "Roland Unger", license: "CC BY-SA 3.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0", source: "https://commons.wikimedia.org/wiki/File:SiwaSandDunes.jpg" },
]

export const SHARM_PHOTOS = [
  { src: '/sharm/naama.jpg', caption: n("Naama Bay", "Наама шығанағы", "Бухта Наама", "خليج نعمة"), artist: "Marc Ryckaert", license: "CC BY 3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0", source: "https://commons.wikimedia.org/wiki/File:Naama_Bay_R01.jpg" },
  { src: '/sharm/boats.jpg', caption: n("Boats off Sharm El Sheikh", "Шарм-эш-Шейх жағалауындағы қайықтар", "Лодки у берегов Шарм-эш-Шейха", "قوارب قبالة شرم الشيخ"), artist: "Tanya Dedyukhina", license: "CC BY 3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0", source: "https://commons.wikimedia.org/wiki/File:Sharm_El_Sheikh_-_panoramio_(15).jpg" },
  { src: '/sharm/mosque.jpg', caption: n("Al Sahaba Mosque from the sea", "Теңізден көрінген Әс-Сахаба мешіті", "Мечеть ас-Сахаба с моря", "مسجد الصحابة من البحر"), artist: "Mr.Rosewater", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Al-Sahaba_Mosque_in_Sharm_El-Sheikh1.jpg" },
  { src: '/sharm/market.jpg', caption: n("The Old Market", "Ескі базар", "Старый рынок", "السوق القديم"), artist: "Tanya Dedyukhina", license: "CC BY 3.0", licenseUrl: "https://creativecommons.org/licenses/by/3.0", source: "https://commons.wikimedia.org/wiki/File:Sharm_El_Sheikh_Old_Market_-_panoramio.jpg" },
]

export const ALEXANDRIA_PHOTOS = [
  { src: '/alexandria/qaitbay.jpg', caption: n("Citadel of Qaitbay from above", "Қайтбай қамалы жоғарыдан", "Цитадель Кайт-Бей сверху", "قلعة قايتباي من الجو"), artist: "Hmkree", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:%D9%82%D9%84%D8%B9%D8%A9_%D9%82%D8%A7%D9%8A%D8%AA%D8%A8%D8%A7%D9%8A_%D9%85%D9%86_%D8%A7%D9%84%D8%AC%D9%88.jpg" },
  { src: '/alexandria/stanley.jpg', caption: n("Stanley Bridge", "Стэнли көпірі", "Мост Стэнли", "كوبري ستانلي"), artist: "Шухрат Саъдиев", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Stanley_Bridge,_Alexandria,_Jan._2019-1.jpg" },
  { src: '/alexandria/montaza.jpg', caption: n("Montaza Palace at night", "Түнгі Мунтаза сарайы", "Дворец Монтаза ночью", "قصر المنتزه ليلًا"), artist: "Ashraf f. bakry", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Motazah_palace_-_Alexandria.jpg" },
  { src: '/alexandria/corniche.jpg', caption: n("The Alexandria seafront", "Александрия жағалауы", "Побережье Александрии", "ساحل الإسكندرية"), artist: "TheEgyptian", license: "CC BY-SA 3.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0", source: "https://commons.wikimedia.org/wiki/File:San_Stefano_Grand_Plaza.JPG" },
]

// Credits for card photos that have no gallery of their own.
export const CARD_CREDITS = [
  { id: 'dahab', artist: "Petar Milošević", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Blue_Whole,_Dahab.jpg" },
  { id: 'luxor', artist: "Holger Uwe Schmitt", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:1550_bis_1070_v._Chr._ca._wurde_der_Tempel_von_Luxor_erbaut._01.jpg" },
  { id: 'aswan', artist: "Vyacheslav Argenberg", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0", source: "https://commons.wikimedia.org/wiki/File:Panoramic_view_of_Aswan,_Egypt.jpg" },
  { id: 'hurghada', artist: "Michael Botros", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0", source: "https://commons.wikimedia.org/wiki/File:South_Hurghada.jpg" },
  { id: 'zayed', artist: "Ihabshalaby", license: "Public domain", licenseUrl: "", source: "https://commons.wikimedia.org/wiki/File:ZayedCity2.jpg" },
  { id: 'fifth', artist: "Slyronit", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Inside_Point_90_Mall,_New_Cairo_at_Night.jpg" },
]

// Some browsers ship without Kazakh country names.
function regionNames(lang: Lang) {
  return new Intl.DisplayNames([lang, lang === 'kk' ? 'ru' : 'en'], { type: 'region' })
}

export function countryName(code: string, lang: Lang) {
  return regionNames(lang).of(code) ?? code
}

export function countries(lang: Lang) {
  const names = regionNames(lang)
  // Egypt, where Asiiya began, leads the list.
  const rest = COUNTRIES.filter((code) => code !== 'EG').map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name, lang))
  return [{ code: 'EG', name: names.of('EG') ?? 'EG' }, ...rest]
}

// Photos of the owner, stored under public/owner/.
export const OWNER_PHOTOS: string[] = ['/owner/yasser-1.jpg', '/owner/yasser-2.jpg', '/owner/yasser-3.jpg']
