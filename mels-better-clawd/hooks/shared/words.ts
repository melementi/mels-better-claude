// the window's words in the desktop app's languages, and which of them to speak
import type { EngineInterface } from 'claude-code'
import { live } from './live'
import { isWindows, system32 } from './machine'

// the window's words in the 35 languages the desktop app speaks, fields in the order of WORD_KEYS: two section heads,
// a title and a line for each setting, the two states of a switch, the seconds (`{n}`); `{v}` is the footer's figure
const WORD_KEYS = ['g1', 'g2', 'fx', 'fxd', 'sp', 'spd', 'ac', 'acd', 'st', 'std', 'sn', 'snd', 'enabled', 'disabled', 'secs', 'cx', 'cxd', 'ns', 'nsd', 'pb', 'pbd', 'off', 'term', 'every'] as const
export type Words = Record<(typeof WORD_KEYS)[number], string>
const WORDS: Record<string, string> = {
  en: 'Appearance|Behavior|Effects|Twinkling dots in the bar and the agent rows|Speed|Show {v} in the footer|Auto-close|A finished bar leaves on its own|Stays for|How long a finished bar stays|Sounds|A chime on a question and on the finish|On|Off|{n} s|Context bar|Show how full the context window is in the footer|Next steps|Suggested prompts after an answer (one model call each)|Prompt buttons|Send and voice buttons beside the prompt|Off|Terminal|Everywhere',
  ru: 'Вид|Поведение|Эффекты|Мерцание точек в полосе и строках агентов|Скорость|Показывать {v} в футере|Автозакрытие|Готовая полоса уходит сама|Время показа|Сколько готовая полоса видна|Звуки|Сигнал при вопросе и финише|Вкл|Выкл|{n} с|Полоса контекста|Показывать в футере, насколько заполнено контекстное окно|Следующие шаги|Подсказки запросов после ответа (один вызов модели на каждую)|Кнопки запроса|Кнопки отправки и голоса рядом с запросом|Выкл|Терминал|Везде',
  uk: 'Вигляд|Поведінка|Ефекти|Мерехтіння точок у смузі та рядках агентів|Швидкість|Показувати {v} у футері|Автозакриття|Готова смуга зникає сама|Час показу|Скільки готова смуга видна|Звуки|Сигнал при питанні й завершенні|Увімк|Вимк|{n} с|Смуга контексту|Показувати в футері, наскільки заповнене контекстне вікно|Наступні кроки|Підказки запитів після відповіді (один виклик моделі на кожну)|Кнопки запиту|Кнопки надсилання й голосу біля запиту|Вимк|Термінал|Скрізь',
  de: 'Darstellung|Verhalten|Effekte|Funkelnde Punkte im Balken und in den Agentenzeilen|Tempo|{v} in der Fußzeile zeigen|Automatisch schließen|Ein fertiger Balken geht von selbst|Anzeigedauer|Wie lange ein fertiger Balken bleibt|Töne|Signal bei Frage und Abschluss|An|Aus|{n} s|Kontextleiste|Zeigt in der Fußzeile, wie voll das Kontextfenster ist|Nächste Schritte|Vorgeschlagene Eingaben nach einer Antwort (je ein Modellaufruf)|Eingabe-Schaltflächen|Senden- und Sprach-Schaltflächen neben der Eingabe|Aus|Terminal|Überall',
  fr: 'Apparence|Comportement|Effets|Points scintillants dans la barre et les lignes d’agents|Vitesse|Afficher {v} dans le pied de page|Fermeture auto|Une barre terminée part d’elle-même|Reste affichée|Combien de temps une barre terminée reste|Sons|Un signal en cas de question et à la fin|Oui|Non|{n} s|Barre de contexte|Affiche dans le pied de page le remplissage de la fenêtre de contexte|Étapes suivantes|Invites suggérées après une réponse (un appel au modèle chacune)|Boutons de saisie|Boutons d’envoi et de voix à côté de la saisie|Non|Terminal|Partout',
  es: 'Apariencia|Comportamiento|Efectos|Puntos que destellan en la barra y las filas de agentes|Velocidad|Mostrar {v} en el pie de página|Cierre automático|Una barra terminada se cierra sola|Permanece|Cuánto se queda una barra terminada|Sonidos|Un aviso ante una pregunta y al terminar|Sí|No|{n} s|Barra de contexto|Muestra en el pie cuánto se ha llenado la ventana de contexto|Próximos pasos|Mensajes sugeridos tras una respuesta (una llamada al modelo cada uno)|Botones del mensaje|Botones de enviar y de voz junto al mensaje|No|Terminal|En todas partes',
  'es-419': 'Apariencia|Comportamiento|Efectos|Puntos que destellan en la barra y las filas de agentes|Velocidad|Mostrar {v} en el pie de página|Cierre automático|Una barra terminada se cierra sola|Permanece|Cuánto tiempo queda una barra terminada|Sonidos|Un aviso ante una pregunta y al terminar|Sí|No|{n} s|Barra de contexto|Muestra en el pie cuánto se ha llenado la ventana de contexto|Próximos pasos|Mensajes sugeridos después de una respuesta (una llamada al modelo cada uno)|Botones del mensaje|Botones de enviar y de voz junto al mensaje|No|Terminal|En todas partes',
  'pt-BR': 'Aparência|Comportamento|Efeitos|Pontos que cintilam na barra e nas linhas dos agentes|Velocidade|Mostrar {v} no rodapé|Fechar sozinho|Uma barra concluída sai sozinha|Fica por|Quanto tempo uma barra concluída fica|Sons|Um aviso em pergunta e conclusão|Sim|Não|{n} s|Barra de contexto|Mostra no rodapé o quanto da janela de contexto está cheio|Próximos passos|Prompts sugeridos após uma resposta (uma chamada ao modelo cada)|Botões do prompt|Botões de enviar e de voz ao lado do prompt|Não|Terminal|Em todo lugar',
  it: 'Aspetto|Comportamento|Effetti|Punti che scintillano nella barra e nelle righe degli agenti|Velocità|Mostra {v} nel piè di pagina|Chiusura automatica|Una barra finita se ne va da sola|Resta per|Quanto resta una barra finita|Suoni|Un segnale per domanda e fine|Sì|No|{n} s|Barra del contesto|Mostra nel piè di pagina quanto è piena la finestra di contesto|Prossimi passi|Prompt suggeriti dopo una risposta (una chiamata al modello ciascuno)|Pulsanti del prompt|Pulsanti di invio e voce accanto al prompt|No|Terminale|Ovunque',
  nl: 'Weergave|Gedrag|Effecten|Fonkelende stippen in de balk en de agentregels|Snelheid|{v} in de voettekst tonen|Automatisch sluiten|Een voltooide balk verdwijnt vanzelf|Blijft staan|Hoe lang een voltooide balk blijft|Geluiden|Een signaal bij een vraag en het einde|Aan|Uit|{n} s|Contextbalk|Toont in de voettekst hoe vol het contextvenster is|Volgende stappen|Voorgestelde prompts na een antwoord (elk één modelaanroep)|Promptknoppen|Verzend- en spraakknoppen naast de prompt|Uit|Terminal|Overal',
  da: 'Udseende|Adfærd|Effekter|Glimtende prikker i bjælken og agentlinjerne|Hastighed|Vis {v} i sidefoden|Luk automatisk|En færdig bjælke forsvinder af sig selv|Bliver i|Hvor længe en færdig bjælke bliver|Lyde|Et signal ved spørgsmål og afslutning|Til|Fra|{n} s|Kontekstlinje|Viser i sidefoden, hvor fuldt kontekstvinduet er|Næste trin|Foreslåede prompter efter et svar (ét modelkald hver)|Prompt-knapper|Send- og stemmeknapper ved siden af prompten|Fra|Terminal|Overalt',
  sv: 'Utseende|Beteende|Effekter|Glittrande punkter i stapeln och agentraderna|Hastighet|Visa {v} i sidfoten|Stäng automatiskt|En klar stapel försvinner av sig själv|Stannar i|Hur länge en klar stapel stannar kvar|Ljud|En signal vid frågor och slut|På|Av|{n} s|Kontextfält|Visar i sidfoten hur fullt kontextfönstret är|Nästa steg|Föreslagna prompter efter ett svar (ett modellanrop vardera)|Promptknappar|Skicka- och röstknappar vid prompten|Av|Terminal|Överallt',
  nb: 'Utseende|Atferd|Effekter|Glitrende prikker i linjen og agentradene|Hastighet|Vis {v} i bunnteksten|Lukk automatisk|En ferdig linje forsvinner av seg selv|Blir i|Hvor lenge en ferdig linje blir|Lyder|Et signal ved spørsmål og slutt|På|Av|{n} s|Kontekstlinje|Viser i bunnteksten hvor fullt kontekstvinduet er|Neste steg|Foreslåtte prompter etter et svar (ett modellkall hver)|Promptknapper|Send- og stemmeknapper ved siden av prompten|Av|Terminal|Overalt',
  fi: 'Ulkoasu|Toiminta|Tehosteet|Tuikkivat pisteet palkissa ja agenttiriveillä|Nopeus|Näytä {v} alatunnisteessa|Sulje automaattisesti|Valmis palkki poistuu itsestään|Näkyy|Kuinka kauan valmis palkki näkyy|Äänet|Merkkiääni kysymyksestä ja valmistumisesta|Päällä|Pois|{n} s|Kontekstipalkki|Näyttää alatunnisteessa, kuinka täynnä kontekstiikkuna on|Seuraavat vaiheet|Ehdotetut kehotteet vastauksen jälkeen (yksi mallikutsu kullekin)|Kehotepainikkeet|Lähetys- ja äänipainikkeet kehotteen vieressä|Pois|Pääte|Kaikkialla',
  tr: 'Görünüm|Davranış|Efektler|Çubukta ve ajan satırlarında parıldayan noktalar|Hız|Alt bilgide {v} göster|Otomatik kapat|Biten çubuk kendiliğinden kalkar|Kalma süresi|Biten çubuk ne kadar kalır|Sesler|Soru ve bitişte uyarı sesi|Açık|Kapalı|{n} sn|Bağlam çubuğu|Alt bilgide bağlam penceresinin ne kadar dolu olduğunu gösterir|Sonraki adımlar|Bir yanıttan sonra önerilen istemler (her biri için bir model çağrısı)|İstem düğmeleri|İstemin yanında gönder ve ses düğmeleri|Kapalı|Terminal|Her yerde',
  id: 'Tampilan|Perilaku|Efek|Titik berkelip di bilah dan baris agen|Kecepatan|Tampilkan {v} di footer|Tutup otomatis|Bilah yang selesai hilang sendiri|Tampil selama|Berapa lama bilah yang selesai tetap tampil|Suara|Bunyi saat pertanyaan dan selesai|Aktif|Nonaktif|{n} dtk|Bilah konteks|Tampilkan seberapa penuh jendela konteks di footer|Langkah berikutnya|Prompt yang disarankan setelah jawaban (satu panggilan model masing-masing)|Tombol prompt|Tombol kirim dan suara di samping prompt|Nonaktif|Terminal|Di mana saja',
  fil: 'Hitsura|Gawi|Mga epekto|Kumikislap na tuldok sa bar at sa mga hanay ng agent|Bilis|Ipakita ang {v} sa footer|Kusang pagsara|Kusang nawawala ang tapos na bar|Tagal|Gaano katagal nananatili ang tapos na bar|Mga tunog|Tunog sa tanong at pagtatapos|On|Off|{n} s|Context bar|Ipakita sa footer kung gaano na kapuno ang context window|Mga susunod na hakbang|Mga iminumungkahing prompt pagkatapos ng sagot (isang tawag sa model bawat isa)|Mga button ng prompt|Mga button ng send at boses sa tabi ng prompt|Off|Terminal|Saanman',
  vi: 'Giao diện|Hành vi|Hiệu ứng|Chấm lấp lánh trong thanh và các dòng tác tử|Tốc độ|Hiện {v} ở chân trang|Tự đóng|Thanh đã xong tự biến mất|Hiển thị trong|Thanh đã xong ở lại bao lâu|Âm thanh|Tiếng báo khi hỏi và khi xong|Bật|Tắt|{n} giây|Thanh ngữ cảnh|Hiển thị cửa sổ ngữ cảnh đã đầy bao nhiêu ở chân trang|Bước tiếp theo|Gợi ý lời nhắc sau câu trả lời (mỗi gợi ý một lần gọi mô hình)|Nút lời nhắc|Nút gửi và giọng nói cạnh lời nhắc|Tắt|Terminal|Mọi nơi',
  th: 'รูปลักษณ์|การทำงาน|เอฟเฟกต์|จุดระยิบระยับในแถบและแถวของเอเจนต์|ความเร็ว|แสดง {v} ที่ส่วนท้าย|ปิดอัตโนมัติ|แถบที่เสร็จแล้วหายไปเอง|แสดงนาน|แถบที่เสร็จแล้วอยู่นานเท่าไร|เสียง|เสียงเตือนเมื่อมีคำถามและเสร็จสิ้น|เปิด|ปิด|{n} วิ|แถบบริบท|แสดงว่าหน้าต่างบริบทเต็มเท่าใดที่ส่วนท้าย|ขั้นตอนถัดไป|พรอมต์ที่แนะนำหลังคำตอบ (เรียกโมเดลหนึ่งครั้งต่อรายการ)|ปุ่มพรอมต์|ปุ่มส่งและเสียงข้างพรอมต์|ปิด|เทอร์มินัล|ทุกที่',
  ja: '表示|動作|エフェクト|バーとエージェント行のドットがきらめく|速度|フッターに {v} を表示|自動で閉じる|完了したバーが自動で消える|表示時間|完了したバーを残す時間|サウンド|質問・完了時に音を鳴らす|オン|オフ|{n}秒|コンテキストバー|コンテキストウィンドウの使用量をフッターに表示|次のステップ|回答後に提案するプロンプト（1件につきモデル呼び出し1回）|プロンプトボタン|プロンプトの横に送信・音声ボタンを表示|オフ|ターミナル|すべて',
  ko: '표시|동작|효과|막대와 에이전트 줄의 점이 반짝임|속도|하단에 {v} 표시|자동 닫기|완료된 막대가 스스로 사라짐|표시 시간|완료된 막대가 남아 있는 시간|소리|질문, 완료 시 알림음|켬|끔|{n}초|컨텍스트 막대|컨텍스트 창이 얼마나 찼는지 하단에 표시|다음 단계|답변 후 제안하는 프롬프트(각각 모델 호출 1회)|프롬프트 버튼|프롬프트 옆에 전송 및 음성 버튼 표시|끔|터미널|모든 곳',
  'zh-CN': '外观|行为|特效|进度条和代理行中的点会闪烁|速度|在页脚显示 {v}|自动关闭|完成的进度条自动消失|停留时间|完成的进度条保留多久|声音|提问和完成时发出提示音|开|关|{n} 秒|上下文条|在页脚显示上下文窗口的占用程度|下一步|回答后建议的提示（每条一次模型调用）|提示按钮|在提示框旁显示发送和语音按钮|关|终端|所有位置',
  'zh-TW': '外觀|行為|特效|進度條和代理列中的點會閃爍|速度|在頁尾顯示 {v}|自動關閉|完成的進度條自動消失|停留時間|完成的進度條保留多久|聲音|提問和完成時發出提示音|開|關|{n} 秒|上下文條|在頁尾顯示上下文視窗的使用程度|下一步|回答後建議的提示（每則一次模型呼叫）|提示按鈕|在提示框旁顯示傳送和語音按鈕|關|終端機|所有位置',
  hi: 'रूप|व्यवहार|इफ़ेक्ट|बार और एजेंट पंक्तियों में टिमटिमाते बिंदु|गति|फ़ुटर में {v} दिखाएँ|अपने-आप बंद|पूरा हुआ बार खुद हट जाता है|दिखने का समय|पूरा हुआ बार कितनी देर दिखे|आवाज़ें|सवाल और पूरा होने पर संकेत|चालू|बंद|{n} से|संदर्भ बार|फ़ुटर में दिखाएँ कि संदर्भ विंडो कितनी भरी है|अगले कदम|उत्तर के बाद सुझाए गए प्रॉम्प्ट (हर एक के लिए एक मॉडल कॉल)|प्रॉम्प्ट बटन|प्रॉम्प्ट के पास भेजने और आवाज़ के बटन|बंद|टर्मिनल|हर जगह',
  bho: 'रूप|बेवहार|इफ़ेक्ट|बार आ एजेंट के पंक्ति में टिमटिमात बिंदु|रफ़्तार|फ़ुटर में {v} देखाईं|अपने से बंद|पूरा भइल बार अपने से हट जाला|देखाए के समय|पूरा भइल बार केतना देर रही|आवाज|सवाल आ पूरा भइला पर संकेत|चालू|बंद|{n} से|संदर्भ बार|फ़ुटर में देखाईं कि संदर्भ विंडो केतना भरल बा|अगिला कदम|जवाब के बाद सुझावल प्रॉम्प्ट (हर एक खातिर एक मॉडल कॉल)|प्रॉम्प्ट बटन|प्रॉम्प्ट के बगल में भेजे आ आवाज़ के बटन|बंद|टर्मिनल|हर जगह',
  mr: 'स्वरूप|वर्तन|इफेक्ट्स|बार आणि एजंट ओळींमध्ये लुकलुकणारे ठिपके|वेग|फूटरमध्ये {v} दाखवा|आपोआप बंद|पूर्ण झालेला बार आपोआप जातो|दिसण्याचा वेळ|पूर्ण झालेला बार किती वेळ दिसतो|आवाज|प्रश्न आणि पूर्ण झाल्यावर संकेत|सुरू|बंद|{n} से|संदर्भ बार|फूटरमध्ये संदर्भ विंडो किती भरली आहे ते दाखवा|पुढील पावले|उत्तरानंतर सुचवलेले प्रॉम्प्ट (प्रत्येकासाठी एक मॉडेल कॉल)|प्रॉम्प्ट बटणे|प्रॉम्प्टच्या शेजारी पाठवा आणि आवाजाची बटणे|बंद|टर्मिनल|सर्वत्र',
  gu: 'દેખાવ|વર્તન|ઇફેક્ટ્સ|બાર અને એજન્ટ પંક્તિઓમાં ઝબકતા બિંદુઓ|ઝડપ|ફૂટરમાં {v} બતાવો|આપમેળે બંધ|પૂર્ણ થયેલો બાર જાતે જ જાય છે|દેખાવાનો સમય|પૂર્ણ થયેલો બાર કેટલો સમય રહે|અવાજો|પ્રશ્ન અને પૂર્ણ થવા પર સંકેત|ચાલુ|બંધ|{n} સે|સંદર્ભ બાર|ફૂટરમાં સંદર્ભ વિન્ડો કેટલી ભરાઈ છે તે બતાવો|આગળનાં પગલાં|જવાબ પછી સૂચવેલા પ્રોમ્પ્ટ (દરેક માટે એક મોડેલ કૉલ)|પ્રોમ્પ્ટ બટન|પ્રોમ્પ્ટ પાસે મોકલો અને અવાજના બટન|બંધ|ટર્મિનલ|બધે',
  bn: 'চেহারা|আচরণ|ইফেক্ট|বার ও এজেন্টের সারিতে ঝিকমিক বিন্দু|গতি|ফুটারে {v} দেখান|নিজে থেকে বন্ধ|শেষ হওয়া বার নিজেই সরে যায়|দেখানোর সময়|শেষ হওয়া বার কতক্ষণ থাকে|শব্দ|প্রশ্ন ও শেষ হলে সংকেত|চালু|বন্ধ|{n} সেকেন্ড|কনটেক্সট বার|ফুটারে দেখান কনটেক্সট উইন্ডো কতটা ভরেছে|পরবর্তী ধাপ|উত্তরের পর প্রস্তাবিত প্রম্পট (প্রতিটির জন্য একটি মডেল কল)|প্রম্পট বোতাম|প্রম্পটের পাশে পাঠান ও ভয়েস বোতাম|বন্ধ|টার্মিনাল|সবখানে',
  ta: 'தோற்றம்|நடத்தை|விளைவுகள்|பட்டையிலும் முகவர் வரிசைகளிலும் மின்னும் புள்ளிகள்|வேகம்|அடிக்குறிப்பில் {v} காட்டு|தானாக மூடு|முடிந்த பட்டை தானாக மறையும்|காட்டும் நேரம்|முடிந்த பட்டை எவ்வளவு நேரம் இருக்கும்|ஒலிகள்|கேள்வி, முடிவில் ஒலி|ஆன்|ஆஃப்|{n} வி|சூழல் பட்டை|சூழல் சாளரம் எவ்வளவு நிரம்பியுள்ளது என்பதை அடிக்குறிப்பில் காட்டு|அடுத்த படிகள்|பதிலுக்குப் பின் பரிந்துரைக்கப்படும் ப்ராம்ப்ட்கள் (ஒவ்வொன்றுக்கும் ஒரு மாடல் அழைப்பு)|ப்ராம்ப்ட் பொத்தான்கள்|ப்ராம்ப்ட் அருகே அனுப்பு மற்றும் குரல் பொத்தான்கள்|ஆஃப்|டெர்மினல்|எல்லா இடங்களிலும்',
  te: 'రూపం|ప్రవర్తన|ప్రభావాలు|బార్ మరియు ఏజెంట్ వరుసలలో మెరిసే చుక్కలు|వేగం|అడుగున {v} చూపించు|స్వయంగా మూసివేత|పూర్తయిన బార్ దానంతటదే వెళ్తుంది|చూపే సమయం|పూర్తయిన బార్ ఎంతసేపు ఉంటుంది|శబ్దాలు|ప్రశ్న, ముగింపులో సంకేతం|ఆన్|ఆఫ్|{n} సె|సందర్భ బార్|సందర్భ విండో ఎంత నిండిందో అడుగున చూపండి|తదుపరి దశలు|సమాధానం తర్వాత సూచించే ప్రాంప్ట్‌లు (ఒక్కోదానికి ఒక మోడల్ కాల్)|ప్రాంప్ట్ బటన్లు|ప్రాంప్ట్ పక్కన పంపు మరియు వాయిస్ బటన్లు|ఆఫ్|టెర్మినల్|ప్రతిచోటా',
  kn: 'ನೋಟ|ನಡವಳಿಕೆ|ಪರಿಣಾಮಗಳು|ಬಾರ್ ಮತ್ತು ಏಜೆಂಟ್ ಸಾಲುಗಳಲ್ಲಿ ಮಿನುಗುವ ಚುಕ್ಕೆಗಳು|ವೇಗ|ಅಡಿಯಲ್ಲಿ {v} ತೋರಿಸಿ|ಸ್ವಯಂ ಮುಚ್ಚು|ಮುಗಿದ ಬಾರ್ ತಾನಾಗಿ ಹೋಗುತ್ತದೆ|ತೋರಿಸುವ ಸಮಯ|ಮುಗಿದ ಬಾರ್ ಎಷ್ಟು ಹೊತ್ತು ಇರುತ್ತದೆ|ಶಬ್ದಗಳು|ಪ್ರಶ್ನೆ ಮತ್ತು ಮುಕ್ತಾಯದಲ್ಲಿ ಸಂಕೇತ|ಆನ್|ಆಫ್|{n} ಸೆ|ಸಂದರ್ಭ ಬಾರ್|ಸಂದರ್ಭ ವಿಂಡೋ ಎಷ್ಟು ತುಂಬಿದೆ ಎಂಬುದನ್ನು ಅಡಿಟಿಪ್ಪಣಿಯಲ್ಲಿ ತೋರಿಸಿ|ಮುಂದಿನ ಹಂತಗಳು|ಉತ್ತರದ ನಂತರ ಸೂಚಿಸುವ ಪ್ರಾಂಪ್ಟ್‌ಗಳು (ಪ್ರತಿಯೊಂದಕ್ಕೂ ಒಂದು ಮಾಡೆಲ್ ಕರೆ)|ಪ್ರಾಂಪ್ಟ್ ಬಟನ್‌ಗಳು|ಪ್ರಾಂಪ್ಟ್ ಪಕ್ಕದಲ್ಲಿ ಕಳುಹಿಸು ಮತ್ತು ಧ್ವನಿ ಬಟನ್‌ಗಳು|ಆಫ್|ಟರ್ಮಿನಲ್|ಎಲ್ಲೆಡೆ',
  ml: 'രൂപം|പെരുമാറ്റം|ഇഫക്റ്റുകൾ|ബാറിലും ഏജന്റ് വരികളിലും മിന്നുന്ന കുത്തുകൾ|വേഗം|ഫൂട്ടറിൽ {v} കാണിക്കുക|സ്വയം അടയ്ക്കുക|പൂർത്തിയായ ബാർ സ്വയം മാറും|കാണിക്കുന്ന സമയം|പൂർത്തിയായ ബാർ എത്ര നേരം നിൽക്കും|ശബ്ദങ്ങൾ|ചോദ്യം, പൂർത്തീകരണം എന്നിവയിൽ സൂചന|ഓൺ|ഓഫ്|{n} സെ|സന്ദർഭ ബാർ|സന്ദർഭ വിൻഡോ എത്ര നിറഞ്ഞു എന്ന് ഫൂട്ടറിൽ കാണിക്കുക|അടുത്ത ഘട്ടങ്ങൾ|ഉത്തരത്തിനു ശേഷം നിർദ്ദേശിക്കുന്ന പ്രോംപ്റ്റുകൾ (ഓരോന്നിനും ഒരു മോഡൽ കോൾ)|പ്രോംപ്റ്റ് ബട്ടണുകൾ|പ്രോംപ്റ്റിന് അരികിൽ അയയ്ക്കുക, ശബ്ദ ബട്ടണുകൾ|ഓഫ്|ടെർമിനൽ|എല്ലായിടത്തും',
  am: 'መልክ|ባህሪ|ውጤቶች|በአሞሌው እና በወኪል ረድፎች ውስጥ የሚያብረቀርቁ ነጥቦች|ፍጥነት|{v} በግርጌ አሳይ|ራስ-ሰር መዝጋት|የተጠናቀቀ አሞሌ በራሱ ይሄዳል|የሚቆይበት ጊዜ|የተጠናቀቀ አሞሌ ምን ያህል ይቆያል|ድምጾች|በጥያቄ እና በማጠናቀቅ ጊዜ ምልክት|በርቷል|ጠፍቷል|{n} ሰከ|የአውድ አሞሌ|የአውድ መስኮቱ ምን ያህል እንደሞላ በግርጌ አሳይ|ቀጣይ እርምጃዎች|ከመልስ በኋላ የሚጠቆሙ ጥያቄዎች (እያንዳንዳቸው አንድ የሞዴል ጥሪ)|የጥያቄ አዝራሮች|ከጥያቄው አጠገብ የመላክ እና የድምፅ አዝራሮች|ጠፍቷል|ተርሚናል|በሁሉም ቦታ',
  ha: 'Kamanni|Ɗabi’a|Tasiri|Ɗigogi masu walƙiya a sanda da layukan wakilai|Gudu|Nuna {v} a ƙasan shafi|Rufewa da kanta|Sandar da ta gama tana tafiya da kanta|Lokacin zama|Tsawon lokacin da sandar da ta gama take zama|Sauti|Ƙara a tambaya da ƙarshe|A kunne|A kashe|{n} d|Sandar mahallin|Nuna a ƙasan shafi yadda taga mahallin ta cika|Matakai na gaba|Shawarwarin umarni bayan amsa (kiran samfuri ɗaya kowanne)|Maɓallan umarni|Maɓallan aikawa da murya kusa da umarni|A kashe|Tasha|Ko’ina',
  sw: 'Mwonekano|Tabia|Madoido|Vitone vinavyometameta kwenye upau na safu za mawakala|Kasi|Onyesha {v} kwenye sehemu ya chini|Funga kiotomatiki|Upau uliokamilika huondoka wenyewe|Hukaa kwa|Muda upau uliokamilika unakaa|Sauti|Mlio kwa swali na kumaliza|Imewashwa|Imezimwa|{n} s|Upau wa muktadha|Onyesha kwenye kijachini jinsi dirisha la muktadha lilivyojaa|Hatua zinazofuata|Maombi yanayopendekezwa baada ya jibu (simu moja ya modeli kila moja)|Vitufe vya ombi|Vitufe vya kutuma na sauti kando ya ombi|Imezimwa|Terminal|Kila mahali',
}
// what /config language may hold for each, in English and in the language itself; the longest name found wins, so
// "Spanish (Latin America)" is not taken for Spanish
const LANG_NAMES: Record<string, string> = {
  en: 'english',
  ru: 'russian,русский',
  uk: 'ukrainian,українська',
  de: 'german,deutsch',
  fr: 'french,français,francais',
  es: 'spanish,español,espanol,castellano,spanish (spain),español (españa)',
  'es-419': 'latin american spanish,spanish (latin america),español latino,español (latinoamérica)',
  'pt-BR': 'portuguese,português,portugues,brazilian portuguese,portuguese (brazil)',
  it: 'italian,italiano',
  nl: 'dutch,nederlands',
  da: 'danish,dansk',
  sv: 'swedish,svenska',
  nb: 'norwegian,norsk,bokmål,bokmal',
  fi: 'finnish,suomi',
  tr: 'turkish,türkçe,turkce',
  id: 'indonesian,bahasa indonesia',
  fil: 'filipino,tagalog',
  vi: 'vietnamese,tiếng việt',
  th: 'thai,ไทย',
  ja: 'japanese,日本語',
  ko: 'korean,한국어',
  'zh-CN': 'chinese,simplified chinese,chinese (simplified),mandarin,中文,简体中文',
  'zh-TW': 'traditional chinese,chinese (traditional),繁體中文,繁体中文',
  hi: 'hindi,हिन्दी,हिंदी',
  bho: 'bhojpuri,भोजपुरी',
  mr: 'marathi,मराठी',
  gu: 'gujarati,ગુજરાતી',
  bn: 'bangla,bengali,বাংলা',
  ta: 'tamil,தமிழ்',
  te: 'telugu,తెలుగు',
  kn: 'kannada,ಕನ್ನಡ',
  ml: 'malayalam,മലയാളം',
  am: 'amharic,አማርኛ',
  ha: 'hausa',
  sw: 'swahili,kiswahili',
}
const wordsOf = (lang: string): Words => {
  const parts = (WORDS[lang] ?? WORDS.en ?? '').split('|')
  return Object.fromEntries(WORD_KEYS.map((k, i) => [k, parts[i] ?? ''])) as Words
}
// a language tag (ru, pt-BR, zh-Hant-TW, es-MX) to one of WORDS, or '' for none of them
function fromTag(tag: string) {
  const [base = '', ...rest] = tag.trim().toLowerCase().replaceAll('_', '-').split('-')
  if (base === 'zh') return rest.includes('hans') ? 'zh-CN' : rest.some(r => ['hant', 'tw', 'hk', 'mo'].includes(r)) ? 'zh-TW' : 'zh-CN'
  if (base === 'es') return rest.length === 0 || rest.includes('es') ? 'es' : 'es-419'
  if (base === 'pt') return 'pt-BR'
  if (base === 'no' || base === 'nn') return 'nb'
  if (base === 'tl') return 'fil'
  return Object.hasOwn(WORDS, base) ? base : ''
}
// a name of Chinese that says which script, or where it is written
const TRADITIONAL = /traditional|taiwan|hong kong|macau|hant|繁|正體|台灣|臺灣|香港/
const SIMPLIFIED = /simplified|hans|简体|简化|大陆|中国大陆/
// the language /config language names (a name in English or in the language itself, or a tag), or '' for none of them;
// unset, the row reads "Default (English)", which names no choice. 'zh' for a Chinese that says no script
function fromLanguage(language: string) {
  const v = language.trim().toLowerCase()
  if (!v || /^default\b/.test(v)) return ''
  if (v === 'zh') return 'zh'
  let found = fromTag(v)
  let longest = 0
  if (!found)
    for (const [lang, names] of Object.entries(LANG_NAMES))
      for (const name of names.split(','))
        if (name.length > longest && v.includes(name)) {
          found = lang
          longest = name.length
        }
  if (found === 'zh-CN' && !fromTag(v)) return TRADITIONAL.test(v) ? 'zh-TW' : SIMPLIFIED.test(v) ? 'zh-CN' : 'zh'
  return found
}
// the language the desktop app speaks, as its own settings pick it from these same 35 ("locale" in its config.json);
// '' where there is no app or it says none
async function readAppLocale($: EngineInterface) {
  try {
    const [appData, home] = await Promise.all([$.env.get('APPDATA'), $.env.get('HOME')])
    const paths = appData ? [`${appData}/Claude/config.json`] : home ? [`${home}/Library/Application Support/Claude/config.json`, `${home}/.config/Claude/config.json`] : []
    for (const path of paths) {
      const text = await $.fs.read(path).catch(() => '')
      const locale: unknown = text ? (JSON.parse(text) as { locale?: unknown }).locale : undefined
      if (typeof locale === 'string' && locale) return locale
    }
  } catch {}
  return ''
}
// the system's language, read once: the locale variables, else Windows' own setting (the engine's Intl says en-US there
// whatever the system speaks); '' when neither says
let systemLocale: string | null = null
async function readSystemLocale($: EngineInterface) {
  try {
    const vars = await Promise.all([$.env.get('LC_ALL'), $.env.get('LC_MESSAGES'), $.env.get('LANG')])
    const set = vars.find(v => v && !/^(C|POSIX)([._@]|$)/.test(v))
    if (set) return set.split(/[.@]/)[0] ?? ''
  } catch {}
  if (isWindows($)) {
    const r = await $.process.run([await system32($, 'reg.exe'), 'query', 'HKCU\\Control Panel\\International', '/v', 'LocaleName'], { timeoutMs: 2000 }).catch(() => null)
    const found = r ? /LocaleName\s+REG_SZ\s+(\S+)/.exec(r.stdout) : null
    if (found?.[1]) return found[1]
  }
  return ''
}
const intlLocale = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale
  } catch {
    return ''
  }
}
// live.words starts here, not in live.ts: live.ts cannot call into this file, which imports it
live.words = wordsOf('en')
// true when the language changed: the caller then writes the choices, which draws the footer and the window again
export const useLang = (code: string) => {
  if (code === live.langCode || !Object.hasOwn(WORDS, code)) return false
  live.langCode = code
  live.words = wordsOf(code)
  return true
}
// the window speaks the language Claude answers in (/config language), else the desktop app's, else the system's, else
// English; a Chinese that names no script takes the one the app or the system writes in. Read when the session starts
// and each time the window opens, so a language set in between is spoken next
export async function readWords($: EngineInterface, rows: readonly { key: string; value: unknown }[]) {
  const row = rows.find(r => r.key === 'language')
  const named = fromLanguage(typeof row?.value === 'string' ? row.value : '')
  if (named && named !== 'zh') return useLang(named)
  const local = fromTag(await readAppLocale($)) || fromTag((systemLocale ??= await readSystemLocale($))) || fromTag(intlLocale())
  return useLang(named === 'zh' ? (local === 'zh-TW' ? 'zh-TW' : 'zh-CN') : local || 'en')
}
