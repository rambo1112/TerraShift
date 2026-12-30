// Name columns follow the order in scripts/atlas.py.
export const languages = {
  en: 'English',
  es: 'Español',
  pt: 'Português',
  fr: 'Français',
  de: 'Deutsch',
  it: 'Italiano',
  nl: 'Nederlands',
  pl: 'Polski',
  ru: 'Русский',
  tr: 'Türkçe',
  hi: 'हिन्दी',
  vi: 'Tiếng Việt',
  ja: '日本語',
  ko: '한국어',
  zh: '中文',
}

const keys =
  'compare|search|clear|presets|share|help|globe|rotate|color|area|population|info|remove|years|present|origin|large|small|name|added|layers|borders|clouds|grid|labels|credits|move|twist|zoom|another|empty|none|copied|history|continent|aliases'.split(
    '|',
  )
const text = {
  en: 'Compare sizes|Search countries and states|Clear all|Popular comparisons|Share|How to use|On globe|Rotation|Color|Area|Population|Details|Remove|Available years|Present|Return to origin|Largest first|Smallest first|Name|Order added|Globe layers|Country borders|Clouds|Latitude & longitude|Outline labels|Map credits|Drag to move|Shift + drag to rotate|Scroll to zoom|Add another place to compare areas.|Search for a place to get started.|No results|Comparison link copied|Historical outline|Continent|Also known as',
  es: 'Comparar tamaños|Buscar países y regiones|Borrar|Comparaciones|Compartir|Ayuda|En el globo|Rotación|Color|Área|Población|Detalles|Quitar|Años disponibles|Actual|Volver al origen|Mayor primero|Menor primero|Nombre|Orden de adición|Capas|Fronteras|Nubes|Latitud y longitud|Etiquetas|Créditos|Arrastrar para mover|Mayús + arrastrar para girar|Rueda para ampliar|Añade otro lugar para comparar.|Busca un lugar.|Sin resultados|Enlace copiado|Contorno histórico|Continente|Otros nombres',
  pt: 'Comparar áreas|Buscar países e estados|Limpar|Comparações|Compartilhar|Ajuda|No globo|Rotação|Cor|Área|População|Detalhes|Remover|Anos disponíveis|Atual|Voltar à origem|Maior primeiro|Menor primeiro|Nome|Ordem de inclusão|Camadas|Fronteiras|Nuvens|Latitude e longitude|Rótulos|Créditos|Arraste para mover|Shift + arraste para girar|Role para ampliar|Adicione outro lugar para comparar.|Busque um lugar.|Sem resultados|Link copiado|Contorno histórico|Continente|Outros nomes',
  fr: 'Comparer|Pays et régions|Effacer|Comparaisons|Partager|Aide|Sur le globe|Rotation|Couleur|Superficie|Population|Détails|Retirer|Années|Présent|Position initiale|Plus grand|Plus petit|Nom|Ordre d’ajout|Calques|Frontières|Nuages|Latitude et longitude|Étiquettes|Crédits|Glisser pour déplacer|Maj + glisser pour pivoter|Défiler pour zoomer|Ajoutez un autre lieu pour comparer.|Recherchez un lieu.|Aucun résultat|Lien copié|Tracé historique|Continent|Autres noms',
  de: 'Größenvergleich|Länder und Regionen|Leeren|Vergleiche|Teilen|Hilfe|Auf dem Globus|Drehung|Farbe|Fläche|Bevölkerung|Details|Entfernen|Jahre|Heute|Zum Ursprung|Größte zuerst|Kleinste zuerst|Name|Hinzugefügt|Ebenen|Grenzen|Wolken|Gradnetz|Namen|Quellen|Ziehen zum Bewegen|Umschalt + ziehen zum Drehen|Scrollen zum Zoomen|Weiteren Ort vergleichen.|Ort suchen.|Keine Ergebnisse|Link kopiert|Historisch|Kontinent|Andere Namen',
  it: 'Confronta aree|Cerca paesi e regioni|Cancella|Confronti|Condividi|Aiuto|Sul globo|Rotazione|Colore|Area|Popolazione|Dettagli|Rimuovi|Anni|Oggi|Torna all’origine|Più grande|Più piccolo|Nome|Ordine di aggiunta|Livelli|Confini|Nuvole|Reticolo|Etichette|Crediti|Trascina per spostare|Maiusc + trascina per ruotare|Scorri per zoomare|Aggiungi un altro luogo.|Cerca un luogo.|Nessun risultato|Link copiato|Storico|Continente|Altri nomi',
  nl: 'Vergelijken|Zoek landen en regio’s|Wissen|Vergelijkingen|Delen|Hulp|Op de globe|Rotatie|Kleur|Oppervlakte|Bevolking|Details|Verwijderen|Jaren|Heden|Terug naar oorsprong|Grootste eerst|Kleinste eerst|Naam|Toegevoegd|Lagen|Grenzen|Wolken|Graadnet|Labels|Bronnen|Slepen om te verplaatsen|Shift + slepen om te draaien|Scrollen om te zoomen|Voeg een plaats toe.|Zoek een plaats.|Geen resultaten|Link gekopieerd|Historisch|Continent|Andere namen',
  pl: 'Porównaj|Szukaj państw i regionów|Wyczyść|Porównania|Udostępnij|Pomoc|Na globie|Obrót|Kolor|Powierzchnia|Ludność|Szczegóły|Usuń|Lata|Dziś|Wróć do początku|Największe|Najmniejsze|Nazwa|Dodane|Warstwy|Granice|Chmury|Siatka|Etykiety|Źródła|Przeciągnij, aby przenieść|Shift + przeciągnij, aby obrócić|Przewiń, aby powiększyć|Dodaj kolejne miejsce.|Wyszukaj miejsce.|Brak wyników|Skopiowano link|Historia|Kontynent|Inne nazwy',
  ru: 'Сравнение|Страны и регионы|Очистить|Сравнения|Поделиться|Помощь|На глобусе|Поворот|Цвет|Площадь|Население|Сведения|Удалить|Годы|Сегодня|Вернуть на место|Сначала крупные|Сначала мелкие|Название|Порядок добавления|Слои|Границы|Облака|Сетка|Названия|Источники|Перетащить|Shift + перетаскивание для поворота|Колесо для масштаба|Добавьте ещё одно место.|Найдите место.|Не найдено|Ссылка скопирована|История|Континент|Другие названия',
  tr: 'Karşılaştır|Ülke ve bölge ara|Temizle|Karşılaştırmalar|Paylaş|Yardım|Kürede|Döndür|Renk|Alan|Nüfus|Ayrıntılar|Kaldır|Yıllar|Günümüz|Konumuna geri dön|En büyük|En küçük|Ad|Ekleme sırası|Katmanlar|Sınırlar|Bulutlar|Enlem ve boylam|Etiketler|Kaynaklar|Sürükle|Shift ile döndür|Kaydırarak yakınlaştır|Başka bir yer ekle.|Yer ara.|Sonuç yok|Bağlantı kopyalandı|Tarihî|Kıta|Diğer adlar',
  hi: 'आकार की तुलना|देश या राज्य खोजें|साफ़ करें|लोकप्रिय तुलनाएँ|साझा करें|सहायता|ग्लोब पर|घुमाएँ|रंग|क्षेत्रफल|जनसंख्या|विवरण|हटाएँ|उपलब्ध वर्ष|वर्तमान|मूल स्थान पर लौटें|पहले बड़े|पहले छोटे|नाम|जोड़ने का क्रम|परतें|देश की सीमाएँ|बादल|अक्षांश और देशांतर|नाम|स्रोत|खींचकर ले जाएँ|Shift के साथ खींचकर घुमाएँ|ज़ूम के लिए स्क्रॉल करें|तुलना के लिए दूसरी जगह जोड़ें।|कोई स्थान खोजें।|कोई परिणाम नहीं|लिंक कॉपी किया गया|ऐतिहासिक सीमा|महाद्वीप|अन्य नाम',
  vi: 'So sánh|Tìm quốc gia và vùng|Xóa hết|So sánh phổ biến|Chia sẻ|Trợ giúp|Trên địa cầu|Xoay|Màu|Diện tích|Dân số|Chi tiết|Xóa|Năm|Hiện tại|Vị trí gốc|Lớn nhất|Nhỏ nhất|Tên|Thứ tự thêm|Lớp|Biên giới|Mây|Kinh vĩ tuyến|Nhãn|Nguồn|Kéo để di chuyển|Shift + kéo để xoay|Cuộn để thu phóng|Thêm vị trí khác.|Tìm một nơi.|Không có kết quả|Đã sao chép liên kết|Lịch sử|Châu lục|Tên khác',
  ja: '面積を比較|国や地域を検索|すべて消去|人気の比較|共有|使い方|地球上|回転|色|面積|人口|詳細|削除|年代|現在|元の位置に戻す|大きい順|小さい順|名前|追加順|レイヤー|国境|雲|経緯線|ラベル|出典|ドラッグで移動|Shift + ドラッグで回転|スクロールで拡大|比較する場所を追加。|場所を検索。|結果なし|リンクをコピーしました|過去の境界|大陸|別名',
  ko: '크기 비교|국가 및 지역 검색|전체 삭제|인기 비교|공유|도움말|지구본|회전|색상|면적|인구|세부 정보|삭제|연도|현재|원래 위치로|큰 순서|작은 순서|이름|추가 순서|레이어|국경|구름|위도와 경도|이름표|출처|드래그하여 이동|Shift + 드래그하여 회전|스크롤하여 확대|다른 장소를 추가하세요.|장소를 검색하세요.|결과 없음|링크 복사됨|역사|대륙|다른 이름',
  zh: '面积对比|搜索国家和地区|清空|热门对比|分享|帮助|地球上|旋转|颜色|面积|人口|详情|移除|可选年份|现在|回到原位|从大到小|从小到大|名称|添加顺序|图层|国界|云层|经纬线|名称标签|来源|拖动以移动|Shift + 拖动以旋转|滚动以缩放|添加其他地点进行对比。|搜索地点。|没有结果|链接已复制|历史边界|大洲|别名',
}

const strings = Object.fromEntries(
  Object.entries(text).map(([code, row]) => {
    const values = row.split('|')
    return [code, Object.fromEntries(keys.map((k, i) => [k, values[i]]))]
  }),
)
export const translate = (code, key) => strings[code]?.[key] ?? strings.en[key] ?? key
