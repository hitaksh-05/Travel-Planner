/**
 * Words for visas, passports, vaccinations and diseases in the main languages of
 * Europe and Asia, and for safety in those of the site. Without spaces between
 * words or with endings after them, only the part that does not change is listed.
 * This cannot be complete: the instructions ask the provider to do the same by
 * itself.
 */
const ANYWHERE = [
  // The end of longer words in German and its neighbours, such as "Touristenvisum".
  'visum', 'impfung', 'viisum', 'vízum',
  // Chinese and Japanese. "ビザン" begins Byzantium.
  '签证', '簽證', '免签', '免簽', '护照', '護照', '疫苗', '疟疾', '瘧疾', '登革', '黄热病', '黃熱病',
  'ビザ(?!ン)', '査証', 'パスポート', '旅券', 'ワクチン', '予防接種', 'マラリア', 'デング熱', '黄熱',
  // Korean. "소비자" is a consumer.
  '(?<!소)비자', '여권', '백신', '예방접종', '말라리아', '뎅기', '황열',
  // Hindi, Bengali, Tamil, Telugu.
  'वीज़?ा', 'पासपोर्ट', 'टीकाकरण', 'वैक्सीन', 'मलेरिया', 'डेंगू',
  'ভিসা', 'পাসপোর্ট', 'ভ্যাকসিন', 'ম্যালেরিয়া', 'ডেঙ্গু',
  'விசா', 'பாஸ்போர்ட்', 'கடவுச்சீட்டு', 'தடுப்பூசி', 'மலேரியா', 'వీసా', 'పాస్‌?పోర్ట్', 'మలేరియా',
  // Arabic, Persian, Urdu, Hebrew.
  'تأشير', 'تاشير', 'فيزا', 'جواز (?:ال)?سفر', 'لقاح', 'تطعيم', 'ملاريا', 'ویزا', 'ویزہ', 'گذرنامه', 'پاسپورٹ', 'واکسن', 'ویکسین', 'مالاریا', 'ملیریا',
  'ויזה', 'ויזא', 'דרכון', 'חיסון', 'מלריה',
  // Safety and more health in Hindi. The dot under खतरनाक is optional.
  'सुरक्षित', 'सुरक्षा', 'ख\u093c?तर(?:ना|ा|े|ों)', 'अपराध', 'आतंक', 'पीला बुखार',
  // Thai.
  'วีซ่า', 'หนังสือเดินทาง', 'พาสปอร์ต', 'วัคซีน', 'มาลาเรีย', 'ไข้เลือดออก',
];
const AT_THE_START = [
  // Visas. "Visto" is also "seen" in Italian and Portuguese.
  'visas?(?!\\p{L})', 'visad[oa]s?(?!\\p{L})', 'vistos(?!\\p{L})', '(?:il|un|o|um|del|do|sem|senza|de) visto(?!\\p{L})', 'visto (?:turístico|turistico|d[’\']ingresso|de entrada|per entrare|para entrar)',
  'viz(?:a|e|u|y|ę|ą|os|om|ă|ei|esi|eye|esiz)(?!\\p{L})', 'wiz(?:a|y|ę|ą|ie|om|owy\\p{L}*|owe\\p{L}*)(?!\\p{L})', 'víz[ay](?!\\p{L})', 'vīz', 'βίζα',
  'виз(?:а|ы|у|е|ой|ов\\p{L}*)(?!\\p{L})', 'безвиз', 'віз(?:а|и|у|і|ою|ов\\p{L}*)(?!\\p{L})', 'безвіз', 'thị thực', 'einreisebestimmung',
  // Passports.
  'passports?', 'reisep[aä]ss', 'passeport', 'pasaporte', 'passaport', 'paspoort', 'paszport', 'paspor', 'pașaport', 'pasaport', 'útlevél', 'cestovní pas', 'διαβατήρι', 'паспорт', 'hộ chiếu',
  // Vaccinations.
  'va(?:cc|ks|kc)in', 'vacun', 'vacin', 'impf', 'inenting', 'szczepi', 'očkov', 'oltás', 'rokot', 'cijep', 'cepljen', 'aşı(?:sı|lar\\p{L}*|lan\\p{L}*)?(?!\\p{L})',
  'εμβόλι', 'εμβολι', 'вакцин', 'привив', 'щеплен', 'v[ắa]c[ -]?xin', 'tiêm chủng', 'immuni[sz]ation',
  // Diseases.
  'malari', 'malári', 'paludis', 'sıtma', 'ελονοσία', 'маляр[иі]', 'sốt rét', 'dengue', 'demam berdarah', 'лихорадк',
  'yellow fever', 'gelbfieber', 'fièvre jaune', 'fiebre amarilla', 'febre amarela', 'febbre gialla', 'gele koorts', 'żółt\\p{L}+ (?:febr|gorącz)',
  'rabies', 'tollwut', 'cholera', 'choléra', 'cólera', 'typhoid', 'typhus', 'hepatit', 'zika',
  // Safety.
  '(?:un)?safe(?:ty|ly)?(?!\\p{L})', 'crime(?!\\p{L})', 'terroris',
  // Vaccination shots and "safe" in Hindi, as whole words: "सटीक" is "exact".
  'टीक(?:ा|े|ों)(?![\\p{L}\\p{M}])', 'सेफ(?:्टी)?(?![\\p{L}\\p{M}])',
  // "Sûr" after "bien", "I am" or "it is" means sure, as does "sûr que". "Sur" without the accent is "on".
  '(?<!bien |coup |suis |es |êtes |sommes |c[’\']est )sûr(?:e|s|es)?(?!\\p{L}| que)',
  // Spanish: "segura" is never insurance or "surely"; "seguro" counts after words such as "very" or a name.
  'seguras?(?!\\p{L}| que)', '(?:muy|bastante|tan|totalmente|completamente|relativamente|más|poco) seguros?(?!\\p{L}|(?: de)? que)',
  '(?:es|está) (?!(?:un|el|mi|su|tu) )\\p{L}+ seguro(?!\\p{L}| que)',
  // In Spanish and French. "Seguro" alone is also "insurance" and "surely", and social security is no danger.
  '(?:es|está|son|están) (?:muy )?segur[oa]s?(?!\\p{L}| que)', 'seguridad(?! social)', 'peligros', 'delincuencia', 'criminalidad',
  'sécurité(?! sociale)', 'dangere', 'dangers?(?!\\p{L})', 'criminalité', 'délinquance',
];

const TERMS = new RegExp(`${ANYWHERE.join('|')}|(?<!\\p{L})(?:${AT_THE_START.join('|')})`.normalize('NFC'), 'iu');

/** Whether a text is about what only official sources can answer. */
export const isOfficial = (text: string): boolean => TERMS.test(text.normalize('NFC'));
