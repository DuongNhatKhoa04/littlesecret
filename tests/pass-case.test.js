// tests/pass-case.test.js — Chuyển case: ghép tin theo team, GẤP, tag theo ca, trường bắt buộc, đọc/lưu state, Kết quả không có title.
(function (TW) {
  'use strict';

  const { test, assertEqual } = TW.tests;
  const D = TW.domain;
  const A = TW.application;
  const context = A.context.createContext(TW.registry);
  const config = context.passCase;

  const VALUES = {
    ticket: ' 12345 ', lead: 'https://crm/lead/9', shop: ' ARIA NAIL BAR ', zip: '75001', mid: '8800123',
    phone: '(555) 123-4567', contact: 'Mr. Vương', role: 'Owner', issue: 'Terminal mất kết nối'
  };
  const passCase = (team, values = VALUES, extra = {}) => D.passCase.sanitizePassCase({ team, values, ...extra }, config);
  /** Thời điểm hh:mm giờ VN (UTC+7). */
  const vn = (hours, minutes = 0) => new Date(Date.UTC(2026, 10, 17) + ((hours * 60 + minutes - 7 * 60 + 1440) % 1440) * 60000);
  const buildAt = (now, ...args) => D.passCaseMessage.buildPassCaseMessage({ passCase: passCase(...args), config, now });
  const build = (...args) => buildAt(vn(10), ...args);
  const missing = (...args) => D.passCaseMessage.missingPassCaseFields({ passCase: passCase(...args), config });
  const SALES_TAGS = '@daisy_sale_leader @Kyo_SaleAdmin @Stella_SalesAdmin';
  const MKT_NIGHT = '@Chris_MKTSupport_Leader @Trivu_MarketingSupport @lucas_mktsupport';
  const MKT_DAY = '@Sarah_Pham_AM @josie_am';
  const TECH_NIGHT = '@vinny_tech @brian_technical';
  const TECH_DAY = '@dustin_tech';
  const CS_NIGHT = '@xuanthor_cs @joyce_cs';
  const CS_DAY = '@ThuTranCS';

  test('pass case: Sales cùng trường, bắt buộc, mẫu tin như MKT (link lead, Issue, Thanks team !); chỉ khác tag Sales mọi giờ', () => {
    assertEqual(build('sales'), [
      'Link Lead: https://crm/lead/9', 'Tên tiệm: ARIA NAIL BAR', 'Zipcode: 75001', 'MID: 8800123', 'CBN: (555) 123-4567 - Mr. Vương - Owner', '',
      'Terminal mất kết nối', '', 'Thanks team !', SALES_TAGS
    ].join('\n'));
    assertEqual(buildAt(vn(22), 'sales').split('\n').pop(), SALES_TAGS);
    assertEqual(missing('sales', { shop: 'A', role: '' }), missing('mkt', { shop: 'A', role: '' }));
    const fieldsOf = (id) => config.teams.find(team => team.id === id);
    assertEqual(['fields', 'required', 'lines', 'thanks', 'urgent'].map(key => fieldsOf('sales')[key]), ['fields', 'required', 'lines', 'thanks', 'urgent'].map(key => fieldsOf('mkt')[key]));
  });

  test('pass case: CS theo mẫu group CS: link ticket, Tên tiệm: / Zipcode: / MID: mỗi dòng, CBN, Issue, Thanks team !; tag ca 1-3 8:00 PM – 5:00 AM, ca 2 sau 5:00 AM', () => {
    assertEqual(buildAt(vn(21), 'cs', { ...VALUES, ticket: 'https://crm/ticket/7' }), [
      'Link Ticket: https://crm/ticket/7', 'Tên tiệm: ARIA NAIL BAR', 'Zipcode: 75001', 'MID: 8800123', 'CBN: (555) 123-4567 - Mr. Vương - Owner', '',
      'Terminal mất kết nối', '', 'Thanks team !', CS_NIGHT
    ].join('\n'));
    const tagLine = (now) => buildAt(now, 'cs').split('\n').pop();
    assertEqual([vn(20), vn(4, 59), vn(5), vn(19, 59)].map(tagLine), [CS_NIGHT, CS_NIGHT, CS_DAY, CS_DAY]);
    assertEqual(missing('cs', { shop: 'A', role: '' }), ['CBN', 'Tên người liên hệ', 'Link Ticket', 'ZIP Code', 'MID', 'Issue']);
  });

  test('pass case: MKT theo mẫu group MKT: link lead, Tên tiệm: / Zipcode: / MID: mỗi dòng, CBN Phone - Tên - Vai trò, dòng trống, Issue, Thanks team !', () => {
    assertEqual(build('mkt'), [
      'Link Lead: https://crm/lead/9', 'Tên tiệm: ARIA NAIL BAR', 'Zipcode: 75001', 'MID: 8800123', 'CBN: (555) 123-4567 - Mr. Vương - Owner', '',
      'Terminal mất kết nối', '', 'Thanks team !', MKT_DAY
    ].join('\n'));
    assertEqual(build('mkt', { shop: 'A', phone: '1', role: 'Staff' }), ['Tên tiệm: A', 'CBN: 1 - Staff', '', 'Thanks team !', MKT_DAY].join('\n'));
    assertEqual(build('mkt', { issue: 'x' }), ['x', '', 'Thanks team !', MKT_DAY].join('\n'));
    assertEqual(missing('mkt', { shop: 'A', role: '' }), ['CBN', 'Tên người liên hệ', 'Link Lead', 'ZIP Code', 'MID', 'Issue']);
  });

  test('pass case: MKT tag theo ca giờ VN: 8:00 PM – 6:00 AM ca đêm (qua 0h), 6:00 AM – 8:00 PM ca 2', () => {
    const tagLine = (now) => buildAt(now, 'mkt').split('\n').pop();
    assertEqual([vn(20), vn(23, 59), vn(0), vn(5, 59), vn(6), vn(12), vn(19, 59)].map(tagLine),
      [MKT_NIGHT, MKT_NIGHT, MKT_NIGHT, MKT_NIGHT, MKT_DAY, MKT_DAY, MKT_DAY]);
  });

  test('pass case: FT thay chữ CBN đầu dòng; ENG thêm cuối dòng CBN (VIE mặc định không in); chưa nhập Phone / Tên / Vai trò thì vẫn bỏ dòng', () => {
    const cbnLine = (team, extra, values = VALUES) => build(team, values, extra).split('\n').find(line => /^(CBN|FT):/.test(line)) || null;
    assertEqual([
      cbnLine('tech', { callVia: 'ft' }), cbnLine('tech', { language: 'eng' }), cbnLine('sales', { callVia: 'ft', language: 'eng' }),
      cbnLine('mkt', { callVia: 'ft', language: 'eng' }, { ...VALUES, phone: '', contact: '', role: '' })
    ], [
      'FT: (555) 123-4567 - Mr. Vương - Owner', 'CBN: (555) 123-4567 - Mr. Vương - Owner - ENG', 'FT: (555) 123-4567 - Mr. Vương - Owner - ENG', null
    ]);
  });

  test('pass case: CBN / FT, VIE / ENG: mặc định CBN + VIE, giá trị lạ => mặc định; đổi bằng setSwitch / cycleSwitch; Ticket mới về mặc định', () => {
    const odd = D.passCase.sanitizePassCase({ callVia: 'zalo', language: 'eng' }, config);
    assertEqual([odd.callVia, odd.language], ['cbn', 'eng']);
    const { store, service } = setup({ nav: { group: 'ticket', ticketType: 'transfer' } });
    const picked = () => [store.get().passCase.callVia, store.get().passCase.language];
    assertEqual(picked(), ['cbn', 'vie']);
    service.cycleSwitch('callVia');
    service.setSwitch('language', 'eng');
    service.setSwitch('language', 'fr');
    assertEqual(picked(), ['ft', 'eng']);
    service.cycleSwitch('callVia');
    assertEqual(picked(), ['cbn', 'eng']);
    service.reset();
    assertEqual(picked(), ['cbn', 'vie']);
  });

  test('pass case: Tech theo mẫu group Tech: link lead, Tên tiệm: …, CBN Phone - Tên - Vai trò, dòng trống, Issue, Thanks team !', () => {
    assertEqual(build('tech'), [
      'Link Lead: https://crm/lead/9', 'Tên tiệm: ARIA NAIL BAR', 'CBN: (555) 123-4567 - Mr. Vương - Owner', '',
      'Terminal mất kết nối', '', 'Thanks team !', TECH_DAY
    ].join('\n'));
    assertEqual(missing('tech', { lead: 'x', role: '' }), ['CBN', 'Tên người liên hệ', 'Tên tiệm', 'Issue']);
  });

  test('pass case: GẤP mọi team: tick => 🔥🔥🔥 URGENT!! ngay dưới link lead, link ticket', () => {
    const urgent = (team) => build(team, { ...VALUES, ticket: 'https://crm/ticket/7' }, { urgent: true }).split('\n').slice(0, 3);
    assertEqual(['tech', 'mkt', 'cs', 'sales'].map(urgent), [
      ['Link Lead: https://crm/lead/9', '🔥🔥🔥 URGENT!!', 'Tên tiệm: ARIA NAIL BAR'],
      ['Link Lead: https://crm/lead/9', '🔥🔥🔥 URGENT!!', 'Tên tiệm: ARIA NAIL BAR'],
      ['Link Ticket: https://crm/ticket/7', '🔥🔥🔥 URGENT!!', 'Tên tiệm: ARIA NAIL BAR'],
      ['Link Lead: https://crm/lead/9', '🔥🔥🔥 URGENT!!', 'Tên tiệm: ARIA NAIL BAR']
    ]);
  });

  test('pass case: Tech tag theo ca giờ VN: 8:00 PM – 4:00 AM ca 1-3 (qua 0h), 4:00 AM – 8:00 PM ca 2', () => {
    const tagLine = (now) => buildAt(now, 'tech').split('\n').pop();
    assertEqual([vn(20), vn(0), vn(3, 59), vn(4), vn(12), vn(19, 59)].map(tagLine),
      [TECH_NIGHT, TECH_NIGHT, TECH_NIGHT, TECH_DAY, TECH_DAY, TECH_DAY]);
  });

  test('pass case: tag chỉnh tay theo team: bỏ tick = không tag, người thêm tay tag mọi ca (sau người của ca), trùng người ca thì không lặp', () => {
    const tags = { mkt: { off: ['@josie_am'], extra: ['@helper', '@Sarah_Pham_AM'] } };
    const tagLine = (now) => buildAt(now, 'mkt', VALUES, { tags }).split('\n').pop();
    assertEqual([tagLine(vn(10)), tagLine(vn(22))], ['@Sarah_Pham_AM @helper', MKT_NIGHT + ' @helper @Sarah_Pham_AM']);
    const listed = D.passCaseMessage.passCaseTags({ passCase: passCase('mkt', VALUES, { tags }), config, now: vn(10) });
    assertEqual(listed, [
      { name: '@Sarah_Pham_AM', on: true, extra: false }, { name: '@josie_am', on: false, extra: false }, { name: '@helper', on: true, extra: true }
    ]);
    assertEqual(buildAt(vn(10), 'mkt', VALUES, { tags: { mkt: { off: ['@Sarah_Pham_AM', '@josie_am'], extra: [] } } }).split('\n').pop(), 'Thanks team !');
    assertEqual(['  an  vo ', '@x', '  '].map(D.passCase.toTagName), ['@an_vo', '@x', '']);
  });

  test('pass case: tag thêm / bỏ tick lưu theo team; Ticket mới bỏ người thêm tay, giữ ô tick người chính; tên thêm tay vào gợi ý của team đó', () => {
    const { storage, repository, store, service, tagHistory } = setup({ nav: { group: 'ticket', ticketType: 'transfer' } });
    service.setTeam('cs');
    assertEqual([service.addTag(' minh '), service.addTag('  '), service.addTag('@an')], [true, false, true]);
    assertEqual([tagHistory.forTeam('cs').list(), tagHistory.forTeam('mkt').list(), storage.data[context.app.tagKey]], [['@an', '@minh'], [], { cs: ['@an', '@minh'] }]);
    service.setTagOn('@ThuTranCS', false);
    service.setValue('shop', 'ARIA');
    service.reset();
    repository.save(store.get());
    const reloaded = setup(storage.data[context.app.storageKey]).session.passCase();
    assertEqual([reloaded.values.shop, reloaded.tags.cs, reloaded.tags.mkt], ['', { off: ['@ThuTranCS'], extra: [] }, { off: [], extra: [] }]);
    service.setTeam('cs');
    service.addTag('@minh');
    service.removeTag('@minh');
    service.setTagOn('@ThuTranCS', true);
    assertEqual([store.get().passCase.tags.cs, tagHistory.forTeam('cs').list()], [{ off: [], extra: [] }, ['@minh', '@an']]);
  });

  test('pass case: bật Giữ tag => Ticket mới giữ nguyên người thêm tay và ô tick; F5 vẫn nhớ đang bật', () => {
    const { storage, repository, store, service } = setup({ nav: { group: 'ticket', ticketType: 'transfer' } });
    service.setTeam('cs');
    service.addTag('@minh');
    service.setTagOn('@ThuTranCS', false);
    service.setKeepTags(true);
    service.reset();
    assertEqual([store.get().passCase.keepTags, store.get().passCase.tags.cs], [true, { off: ['@ThuTranCS'], extra: ['@minh'] }]);
    repository.save(store.get());
    assertEqual(setup(storage.data[context.app.storageKey]).session.passCase().keepTags, true);
  });

  test('pass case: gợi ý tag bản .14 (1 danh sách chung) => mỗi team nhận 1 bản; ghi 1 team không mất team khác; dữ liệu hỏng => rỗng', () => {
    const fake = (saved) => { const data = { [context.app.tagKey]: saved }; return { data, read: (key) => data[key], write: (key, value) => { data[key] = JSON.parse(JSON.stringify(value)); return true; } }; };
    const storage = fake(['@a', '@b']);
    const history = A.tagHistoryService.createTagHistoryService({ context, storage });
    history.forTeam('tech').forget('@a');
    history.forTeam('tech').remember('c');
    const reloaded = A.tagHistoryService.createTagHistoryService({ context, storage });
    assertEqual(['sales', 'mkt', 'cs', 'tech'].map(id => reloaded.forTeam(id).list()), [['@a', '@b'], ['@a', '@b'], ['@a', '@b'], ['@c', '@b']]);
    assertEqual(A.tagHistoryService.createTagHistoryService({ context, storage: fake('x') }).forTeam('cs').list(), []);
  });

  test('pass case: CBN ghép phần nào có thì in phần đó; Tên tiệm / Zipcode / MID trống thì bỏ dòng đó', () => {
    assertEqual(build('sales', { shop: 'A', mid: '9', role: 'Staff' }), ['Tên tiệm: A', 'MID: 9', 'CBN: Staff', '', 'Thanks team !', SALES_TAGS].join('\n'));
    assertEqual(build('sales', { phone: '(555) 123-4567', contact: 'Ms Lan' }), ['CBN: (555) 123-4567 - Ms Lan', '', 'Thanks team !', SALES_TAGS].join('\n'));
  });

  test('pass case: chưa nhập trường nào của team => rỗng; trường bắt buộc còn thiếu theo thứ tự form', () => {
    assertEqual([build('sales', {}), build('sales', { ticket: 'ABC' })], ['', '']);
    assertEqual(missing('sales', { shop: 'A' }), ['CBN', 'Tên người liên hệ', 'Link Lead', 'ZIP Code', 'MID', 'Issue']);
    assertEqual(['sales', 'mkt', 'cs', 'tech'].map(team => missing(team)), [[], [], [], []]);
  });

  test('pass case: sanitize bỏ team / trường lạ, dữ liệu hỏng', () => {
    const clean = D.passCase.sanitizePassCase({ team: 'xx', urgent: 'yes', values: { shop: 'A', zip: 5, hack: 'x' } }, config);
    assertEqual([clean.team, clean.urgent, clean.values.shop, clean.values.zip, 'hack' in clean.values], ['tech', false, 'A', '', false]);
    assertEqual(D.passCase.sanitizePassCase(null, config), D.passCase.createEmptyPassCase(config));
  });

  function setup(saved) {
    const data = saved ? { [context.app.storageKey]: saved } : {};
    const storage = { data, read: (key) => key in data ? JSON.parse(JSON.stringify(data[key])) : null, write: (key, value) => { data[key] = value; return true; } };
    const repository = A.sessionRepository.createSessionRepository({ storage, context });
    const store = A.store.createStore(repository.load());
    const session = A.session.createSession({ context, store });
    const images = A.imageService.createImageService({ files: { readAsDataUrl: async () => 'data:image/png;base64,' }, onChecklistImage: () => {} });
    const output = A.outputService.createOutputService({ context, session, images });
    const tagHistory = A.tagHistoryService.createTagHistoryService({ context, storage });
    const service = A.passCaseService.createPassCaseService({ context, store, images, tagHistory });
    return { storage, repository, store, session, images, output, tagHistory, service };
  }

  test('pass case: state lưu từ bản có Tech Assign (v2026-11-24.26–.30) => bỏ assign và nhóm tag techAssign, giữ phần còn lại', () => {
    const saved = { team: 'tech', assign: true, values: { shop: 'A', ticket: 'https://t' }, tags: { tech: { off: [], extra: ['@x'] }, techAssign: { off: [], extra: ['@ryan-ts'] } } };
    const loaded = D.passCase.sanitizePassCase(saved, config);
    assertEqual([loaded.team, 'assign' in loaded, 'techAssign' in loaded.tags, loaded.tags.tech.extra, loaded.values.ticket], ['tech', false, false, ['@x'], 'https://t']);
    assertEqual(build('tech', { ...VALUES }, { assign: true }), build('tech'));
  });

  test('pass case: state bản trước (chưa có passCase) => form mặc định, ticket giữ nguyên', () => {
    const { session } = setup({ nav: { group: 'ticket', ticketType: 'transfer' }, ticket: { summary: 'cũ' } });
    assertEqual([session.isPassCase(), session.passCase(), session.ticket().summary], [true, D.passCase.createEmptyPassCase(config), 'cũ']);
  });

  test('pass case: sửa form, lưu và đọc lại; đổi team giữ chữ đã nhập', () => {
    const { storage, repository, store, service } = setup({ nav: { group: 'ticket', ticketType: 'transfer' } });
    service.setValue('shop', 'ARIA');
    service.setTeam('tech');
    service.setUrgent(true);
    service.setTeam('nope');
    repository.save(store.get());
    const reloaded = setup(storage.data[context.app.storageKey]).session.passCase();
    assertEqual([reloaded.team, reloaded.urgent, reloaded.values.shop], ['tech', true, 'ARIA']);
  });

  test('pass case: Kết quả ẩn title, khóa copy tới khi đủ trường, không có ảnh; reset chỉ xóa form Chuyển case', () => {
    const { store, output, service } = setup({ nav: { group: 'ticket', ticketType: 'transfer' }, ticket: { summary: 'giữ', blocks: { s1: ['x'] } } });
    assertEqual([output.compute().body, store.get().passCase.team], ['', 'tech']);
    service.setTeam('sales');
    service.setValue('shop', 'ARIA');
    const partial = output.compute();
    assertEqual([partial.showTitle, partial.title, partial.canCopyBody, partial.missingFields],
      [false, '', false, ['CBN', 'Tên người liên hệ', 'Link Lead', 'ZIP Code', 'MID', 'Issue']]);
    Object.entries({ zip: '75001', phone: '(555) 123-4567', contact: 'Lan', lead: 'https://crm/lead/9', mid: '88', issue: 'Hỏi gói' })
      .forEach(([key, value]) => service.setValue(key, value));
    assertEqual([output.compute().body, output.compute().canCopyBody], [[
      'Link Lead: https://crm/lead/9', 'Tên tiệm: ARIA', 'Zipcode: 75001', 'MID: 88', 'CBN: (555) 123-4567 - Lan', '', 'Hỏi gói', '', 'Thanks team !', SALES_TAGS
    ].join('\n'), true]);
    assertEqual([output.imageList(), output.pasteTarget('s1')], [[], 'pass:issue']);   // Sales có Issue: Ctrl+V ảnh vào Issue
    service.reset();
    assertEqual([store.get().passCase, store.get().passCase.team, store.get().ticket.summary], [D.passCase.createEmptyPassCase(config), 'tech', 'giữ']);
  });

  test('thông tin tiệm: chỉ giữ chuỗi đã trim (Link Ticket / Lead, Tên tiệm, MID, ZIP, nội dung), cắt chuỗi quá dài (nội dung 3000); dữ liệu hỏng => null', () => {
    const { sanitizeShopInfo } = D.shopInfo;
    assertEqual(sanitizeShopInfo({ app: 'x', lead: ' https://portal/lead/1 ', shop: ' TEST NAILS ', mid: '123', zip: '75001', phone: '1' }),
      { lead: 'https://portal/lead/1', shop: 'TEST NAILS', mid: '123' });   // ZIP không nhận nữa (kể cả từ bookmark bản cũ): FRT tự hỏi
    assertEqual(sanitizeShopInfo({ shop: 'A', zip: ' 75001 ' }, ['zip']), { shop: 'A', zip: '75001' });   // bản cá nhân nhận thêm ZIP
    assertEqual([sanitizeShopInfo(null), sanitizeShopInfo('abc'), sanitizeShopInfo({ shop: '  ' })], [null, null, null]);
    assertEqual(sanitizeShopInfo({ shop: 'A'.repeat(500) }).shop.length, 300);
    assertEqual([sanitizeShopInfo({ issue: ' PAX - SUCCESS\nFIRST ' }).issue, sanitizeShopInfo({ issue: 'x'.repeat(5000) }).issue.length], ['PAX - SUCCESS\nFIRST', 3000]);
  });

  test('pass case: Dán thông tin tiệm ghi đè trường lấy được, giữ trường khác; không có gì => không đổi', () => {
    const { store, service } = setup({ nav: { group: 'ticket', ticketType: 'transfer' } });
    service.setValue('shop', 'CŨ');
    service.setValue('zip', '11111');
    service.setValue('phone', '(555) 123-4567');
    const filled = service.fillShopInfo({ app: 'x', lead: 'https://portal/lead/9', shop: 'TEST NAILS', mid: '8800123', zip: '' });
    const values = store.get().passCase.values;
    assertEqual([filled, values.lead, values.shop, values.mid, values.zip, values.phone],
      [['lead', 'shop', 'mid'], 'https://portal/lead/9', 'TEST NAILS', '8800123', '11111', '(555) 123-4567']);
    assertEqual([service.fillShopInfo(null), store.get().passCase.values.shop], [[], 'TEST NAILS']);
  });

  test('pass case: nút Chuyển case CS ở ticket => sang Chuyển case team CS, mang Phone / Tên / Vai trò; ô ticket trống giữ chữ cũ, ticket giữ nguyên', () => {
    const ticket = { summary: 'giữ', phone: '(555) 123-4567', merchant: ' Mr. Vương ', role: '' };
    const { store, session, service } = setup({ nav: { group: 'setup', ticketType: 'incident' }, ticket });
    service.setValue('role', 'Owner');
    service.setValue('zip', '75001');
    service.startFromTicket();
    const { team, values } = session.passCase();
    assertEqual([session.isPassCase(), team, values.phone, values.contact, values.role, values.zip, store.get().ticket.summary],
      [true, 'cs', '(555) 123-4567', 'Mr. Vương', 'Owner', '75001', 'giữ']);
  });

  test('pass case: Issue có ảnh (mọi team): Ctrl+V vào Issue, khối Ảnh chỉ ảnh Chuyển case; Ticket mới chỉ xóa ảnh Chuyển case', async () => {
    const { images, output, service } = setup({ nav: { group: 'ticket', ticketType: 'transfer' } });
    const png = () => new Blob([''], { type: 'image/png' });
    await images.add('s1', [png()]);
    await images.add('pass:issue', [png(), png()]);
    service.setTeam('sales');
    assertEqual([output.pasteTarget('s1'), output.imageList().length], ['pass:issue', 2]);
    service.setTeam('mkt');
    assertEqual([output.pasteTarget('s1'), output.imageList().map(entry => entry.label)], ['pass:issue', ['Issue – ảnh 1', 'Issue – ảnh 2']]);
    service.reset();
    await images.clearKeys([]);   // chờ reset xóa xong
    assertEqual([images.list('pass:issue').length, images.list('s1').length], [0, 1]);
  });
  test('pass case CS: lựa chọn dưới GẤP đổi người tag mặc định (thay người theo ca); bỏ chọn => về ca; không vào tin; Ticket mới bỏ chọn', () => {
    const tagsAt = (now, topic) => buildAt(now, 'cs', VALUES, { topic }).split('\n').pop();
    assertEqual([tagsAt(vn(10), 'paper'), tagsAt(vn(22), 'dispute'), tagsAt(vn(10), 'payment'), tagsAt(vn(10), ''), tagsAt(vn(22), 'xx')], [
      '@YPhan_CS', '@ivanie_CS @KhangTran_CS @VictorNg_CS @CS_CrisNguyen', '@Xenia_Accountant @Zoe_Accountant @Olivia_Accountant @Zy_Accountant', CS_DAY, CS_NIGHT
    ]);
    assertEqual(buildAt(vn(10), 'cs', VALUES, { topic: 'dispute' }).split('\n').slice(0, -1), build('cs').split('\n').slice(0, -1));   // tin giữ nguyên
    assertEqual(buildAt(vn(10), 'mkt', VALUES, { topic: 'dispute' }), build('mkt'));   // team không có lựa chọn => như cũ
    const tags = { cs: { off: ['@KhangTran_CS'], extra: ['@helper'] } };
    assertEqual(buildAt(vn(10), 'cs', VALUES, { topic: 'dispute', tags }).split('\n').pop(), '@ivanie_CS @VictorNg_CS @CS_CrisNguyen @helper');
    assertEqual([passCase('cs', VALUES, { topic: 'dispute' }).topic, passCase('cs', VALUES, { topic: 'zzz' }).topic], ['dispute', '']);
    const { store, service } = setup({ nav: { group: 'ticket', ticketType: 'transfer' } });
    service.setTeam('cs');
    service.setTopic('payment');
    assertEqual(store.get().passCase.topic, 'payment');
    service.reset();
    assertEqual(store.get().passCase.topic, '');
  });

  test('dán dòng CBN: Phone - Tên - Vai trò (có / không nhãn CBN, FT, thiếu phần, ENG, mẫu Sales cũ); số / tên thường => null', () => {
    const parse = (text) => D.callerLine.parseCallerLine(text, { roles: context.app.roles, langs: context.app.langs });
    assertEqual(parse('CBN: (315) 941-7310 - Nhung - Owner'), { phone: '(315) 941-7310', name: 'Nhung', role: 'Owner', lang: '' });
    assertEqual(parse(' FT: 3159417310 - Mr. Vương - manager - ENG '), { phone: '(315) 941-7310', name: 'Mr. Vương', role: 'Manager', lang: 'ENG' });
    assertEqual(parse('CBN: (315) 941-7310 - Nhung'), { phone: '(315) 941-7310', name: 'Nhung', role: '', lang: '' });
    assertEqual(parse('CBN: (315) 941-7310'), { phone: '(315) 941-7310', name: '', role: '', lang: '' });
    assertEqual(parse('CBN: (555) 123-4567 – Mr. Vương (Owner)'), { phone: '(555) 123-4567', name: 'Mr. Vương', role: 'Owner', lang: '' });
    assertEqual(parse('(315) 941-7310 - Nhung - Owner'), { phone: '(315) 941-7310', name: 'Nhung', role: 'Owner', lang: '' });
    assertEqual(parse('Link Lead: https://crm/1\nTên tiệm: A\nCBN: +1 315-941-7310 - Lan - Staff\n\nIssue'), { phone: '(315) 941-7310', name: 'Lan', role: 'Staff', lang: '' });
    assertEqual([parse('(315) 941-7310'), parse('Nguyễn Văn An'), parse('Anh - Em'), parse('a\nb'), parse('CBN: ')], [null, null, null, null, null]);
  });

  test('ticket: dán dòng CBN điền Phone / Tên merchant / Vai trò / ngôn ngữ; phần không có thì giữ chữ đang có', () => {
    const { store } = setup({ nav: { group: 'ticket', ticketType: 'incident' } });
    const ticketService = A.ticketService.createTicketService({ context, store });
    ticketService.setField('role', 'Staff');
    ticketService.fillCaller({ phone: '(315) 941-7310', name: 'Nhung', role: '', lang: 'XX' });
    const picked = () => ['phone', 'merchant', 'role', 'lang'].map(field => store.get().ticket[field]);
    const lang = store.get().ticket.lang;
    assertEqual(picked(), ['(315) 941-7310', 'Nhung', 'Staff', lang]);
    ticketService.fillCaller({ phone: '', name: 'Lan', role: 'Owner', lang: 'ENG' });
    assertEqual(picked(), ['(315) 941-7310', 'Lan', 'Owner', 'ENG']);
  });
})(window.TW);
