// config/tickets/pass-case.js — Chuyển case: tin nhắn pass case cho Sales / MKT / CS / Tech (dán vào group của team nhận).
(function (registry) {
  'use strict';

  const { setPassCase } = registry;

  setPassCase({
    labels: {
      team: 'Team nhận', urgent: 'GẤP',
      tags: 'Tag (bỏ tick người hôm nay nghỉ)', tagAdd: 'Thêm', tagPh: '@tên người support thêm', tagRemove: 'Bỏ',
      keepTags: 'Giữ tag khi Ticket mới', topic: 'Loại case (đổi người tag)'
    },

    // Mọi trường của form. Đổi team vẫn giữ chữ đã nhập (trường cùng id = cùng ý nghĩa). id lưu trong state => không đổi id đang có.
    // kind: text (mặc định) | phone (tự format) | choice (options) | multiline.
    // capitalize: tự viết hoa khi gõ: words = chữ đầu mỗi từ (tên người) · lines = chữ đầu mỗi dòng (như ô ticket).
    // images: true => có ô dán ảnh / chụp màn hình dưới trường, ảnh lưu như ảnh ticket (key ảnh theo id trường => không đổi id).
    fields: {
      ticket: { label: 'Link Ticket', ph: 'https://…' },
      lead: { label: 'Link Lead', ph: 'https://…' },
      shop: { label: 'Tên tiệm' },
      zip: { label: 'ZIP Code', inputMode: 'numeric' },
      mid: { label: 'MID' },
      phone: { label: 'CBN', kind: 'phone', ph: 'Số gọi lại' },
      contact: { label: 'Tên người liên hệ', ph: 'Nếu có, vd Mr. Vương', capitalize: 'words' },
      role: { label: 'Vai trò tại tiệm', kind: 'choice', options: ['Owner', 'Manager', 'Staff', 'Partner'] },
      issue: { label: 'Issue', kind: 'multiline', ph: 'Vấn đề cần hỗ trợ', images: true, capitalize: 'lines' }
    },

    // Nút chọn nhanh ngay dưới hàng CBN (mọi team), option đầu là mặc định, Ticket mới về mặc định. id lưu trong state => không đổi.
    // shortcut: Alt+<phím> đổi qua option kế tiếp. callVia: label của option in ở chỗ {via} (đầu dòng CBN).
    // language: suffix khác rỗng thì thêm cuối dòng CBN (VIE mặc định => không in gì).
    switches: {
      callVia: { label: 'Gọi lại qua', shortcut: 'c', options: [{ id: 'cbn', label: 'CBN' }, { id: 'ft', label: 'FT' }] },
      language: { label: 'Ngôn ngữ', shortcut: 'x', options: [{ id: 'vie', label: 'VIE', suffix: '' }, { id: 'eng', label: 'ENG', suffix: 'ENG' }] }
    },

    // Trường chung 1 hàng trên form (chỉ đổi cách xếp, không đổi tin nhắn). Team có từ 2 trường của hàng thì mới xếp chung.
    rows: [['shop', 'zip'], ['phone', 'contact', 'role']],

    // Team mở sẵn khi chưa có dữ liệu và sau Ticket mới.
    defaultTeam: 'tech',

    // Thứ tự team trên form. id lưu trong state => không đổi id đang có.
    // chatId: ID group Telegram của team (nút Gửi Telegram). Hiện mỗi team 1 group thử riêng ("test sale" / "test mkt" / "test cs" / "test tech"); chuyển group thật thì thay ID.
    // fields: thứ tự trên form · required: thiếu thì khóa Copy · tips: lưu ý hiện trên form.
    // urgent: có ô tick GẤP; tick thì chữ này vào chỗ {urgent} trong lines (không tick => bỏ dòng).
    // tags: người cần tag ở dòng cuối; có from/to (giờ VN, HH:MM) thì chỉ tag trong ca đó, from > to = ca qua đêm. Ngoài mọi ca => không tag.
    // topics: lựa chọn ngay dưới ô GẤP (chọn 1, bấm lại = bỏ chọn). Chọn thì người tag mặc định = tags của lựa chọn (thay người theo ca).
    //   Không in vào tin nhắn. id lưu trong state => không đổi id đang có.
    // lines: từng dòng tin nhắn. {id} = giá trị ô (vd 'Tên tiệm: {shop}'), {cbn} = Phone – Tên (Vai trò), {caller} = Phone - Tên - Vai trò,
    //   {via} = CBN / FT (switches.callVia); {cbn}, {caller} có thêm ngôn ngữ ở cuối khi chọn ENG.
    //   Dòng có {…} mà mọi chỗ đều trống thì bỏ dòng. '' = dòng trống (2 dòng trống liền nhau / ở đầu tin chỉ giữ 1 / bỏ).
    // thanks: thay câu cảm ơn chung (thanks bên dưới) cho riêng team này.
    teams: [
      {
        // Trường, bắt buộc, mẫu tin giống hệt MKT (chỉ khác group và người tag)
        id: 'sales', label: 'Sales', chatId: '-1006036162659', thanks: 'Thanks team !', urgent: '🔥🔥🔥 URGENT!!',
        fields: ['phone', 'contact', 'role', 'lead', 'shop', 'zip', 'mid', 'issue'],
        required: ['lead', 'shop', 'zip', 'mid', 'phone', 'contact', 'issue'],
        lines: ['Link Lead: {lead}', '{urgent}', 'Tên tiệm: {shop}', 'Zipcode: {zip}', 'MID: {mid}', '{via}: {caller}', '', '{issue}', ''],
        tags: [{ names: ['@daisy_sale_leader', '@Kyo_SaleAdmin', '@Stella_SalesAdmin'] }]
      },
      {
        id: 'mkt', label: 'MKT', chatId: '-1005636038178', thanks: 'Thanks team !', urgent: '🔥🔥🔥 URGENT!!',
        fields: ['phone', 'contact', 'role', 'lead', 'shop', 'zip', 'mid', 'issue'],
        required: ['lead', 'shop', 'zip', 'mid', 'phone', 'contact', 'issue'],
        lines: ['Link Lead: {lead}', '{urgent}', 'Tên tiệm: {shop}', 'Zipcode: {zip}', 'MID: {mid}', '{via}: {caller}', '', '{issue}', ''],
        tags: [
          { from: '20:00', to: '06:00', names: ['@Chris_MKTSupport_Leader', '@Trivu_MarketingSupport', '@lucas_mktsupport'] },
          { from: '06:00', to: '20:00', names: ['@Sarah_Pham_AM', '@josie_am'] }
        ]
      },
      {
        id: 'cs', label: 'CS', chatId: '-1005811925718', thanks: 'Thanks team !', urgent: '🔥🔥🔥 URGENT!!',
        fields: ['phone', 'contact', 'role', 'ticket', 'shop', 'zip', 'mid', 'issue'],
        required: ['ticket', 'shop', 'zip', 'mid', 'phone', 'contact', 'issue'],
        lines: ['Link Ticket: {ticket}', '{urgent}', 'Tên tiệm: {shop}', 'Zipcode: {zip}', 'MID: {mid}', '{via}: {caller}', '', '{issue}', ''],
        tags: [
          { from: '20:00', to: '05:00', names: ['@xuanthor_cs', '@joyce_cs'] },
          { from: '05:00', to: '20:00', names: ['@ThuTranCS'] }
        ],
        topics: [
          { id: 'paper',   label: 'Order giấy',      tags: ['@YPhan_CS'] },
          { id: 'dispute', label: 'Dispute',         tags: ['@ivanie_CS', '@KhangTran_CS', '@VictorNg_CS', '@CS_CrisNguyen'] },
          { id: 'payment', label: 'Collect payment', tags: ['@Xenia_Accountant', '@Zoe_Accountant', '@Olivia_Accountant', '@Zy_Accountant'] }
        ],
        tips: [
          'Kiểm tra Ticket: xem lại lịch sử ticket trước khi tạo mới để tránh trùng lặp; xem Notes của CS để chủ động cập nhật thông tin cho MC.',
          'Proof: với các case Check Fee, Missing Tip, Double Charge, hỗ trợ MC cung cấp Proof để CS kiểm tra.',
          'Dispute: cố gắng lấy hình Dispute Letter và Receipt có chữ ký (nếu có, không bắt buộc).',
          'Quá tải cuộc gọi: không chờ được MC gửi Proof thì post lên group nhờ team Tech hỗ trợ thu thập.'
        ]
      },
      {
        id: 'tech', label: 'Tech', chatId: '-1005955163372', thanks: 'Thanks team !', urgent: '🔥🔥🔥 URGENT!!',
        fields: ['phone', 'contact', 'role', 'lead', 'shop', 'issue'],
        required: ['lead', 'shop', 'phone', 'contact', 'issue'],
        lines: ['Link Lead: {lead}', '{urgent}', 'Tên tiệm: {shop}', '{via}: {caller}', '', '{issue}', ''],
        tips: [
          'FRT chủ động xử lý các case Basic, không mất nhiều thời gian.',
          'Ưu tiên case Reconnect Terminal, đặc biệt khi tiệm đang có khách chờ thanh toán.',
          'Case khẩn cấp: tick GẤP và mô tả tình trạng thực tế để Tech ưu tiên xử lý.'
        ],
        tags: [
          { from: '20:00', to: '04:00', names: ['@vinny_tech', '@brian_technical'] },
          { from: '04:00', to: '20:00', names: ['@dustin_tech'] }
        ]
      }
    ],

    // Nút cạnh hàng Phone ở form ticket: sang Chuyển case team này, mang theo trường ticket (key ticket -> id trường ở trên).
    fromTicket: { team: 'cs', label: 'Pass case cho CS, mang theo Phone, Tên và Vai trò', fields: { phone: 'phone', merchant: 'contact', role: 'role' } },

    thanks: 'Many thanks team!',   // dòng cuối mọi tin; dòng tag (nếu có) nằm ngay dưới
    tagUtcOffsetMinutes: 7 * 60    // giờ VN = UTC+7, không có giờ mùa hè
  });
})(window.TW.registry);
