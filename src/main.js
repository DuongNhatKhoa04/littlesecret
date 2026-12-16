// src/main.js — Composition root: tạo adapter, inject vào service, gắn UI. Chỉ nối, không có quy tắc nghiệp vụ.
(function (TW) {
  'use strict';

  const { registry, application: A, infra: I, ui: U } = TW;
  const { $ } = U.dom;

  // Infrastructure
  const storage = I.storage.createLocalStorage();
  const clipboard = I.clipboard.createClipboard();
  const files = I.files.createFileAdapter();
  const screenCapture = I.screenCapture.createScreenCapture();
  const ticketFill = I.ticketFill.createTicketFill(registry.app().ticketFill);
  let shopGrabConfig = registry.app().shopGrab;
  // personal:start — bản team không có đoạn này (build_release.py cắt bỏ)
  const personal = registry.personal();
  shopGrabConfig = { ...shopGrabConfig, ...personal.shopGrab };
  // personal:end
  const shopGrab = I.shopGrab.createShopGrab(shopGrabConfig);
  const telegramBot = I.telegramBot.createTelegramBot(registry.app().telegram);
  const imageStore = I.imageStore.createImageStore(registry.app().imageDbName);
  const quota = I.storageQuota.createStorageQuota();
  const phoneInbox = I.phoneInbox.createPhoneInbox();

  // Application
  const context = A.context.createContext(registry);
  const repository = A.sessionRepository.createSessionRepository({ storage, context });
  const store = A.store.createStore(repository.load());
  const notices = A.noticeService.createNoticeService({ config: registry.notifications(), quota });
  const session = A.session.createSession({ context, store });
  const ticketService = A.ticketService.createTicketService({ context, store });
  const smsService = A.smsService.createSmsService({ context, store });
  const shippingService = A.shippingService.createShippingService({ store });
  const reviewService = A.reviewService.createReviewService({ context, store });
  const navigationService = A.navigationService.createNavigationService({ context, store });
  const viewService = A.viewService.createViewService({ store });
  const images = A.imageService.createImageService({ files, imageStore, notices, onChecklistImage: ticketService.markDoneByImage });
  const outputService = A.outputService.createOutputService({ context, session, images, files });
  const tagHistory = A.tagHistoryService.createTagHistoryService({ context, storage });
  const passCaseService = A.passCaseService.createPassCaseService({ context, store, images, tagHistory });
  const categories = A.categoryService.createCategoryService({ context, storage });
  const templateService = A.templateService.createTemplateService({ context, store, session, storage, files, categories });
  const staffService = A.staffService.createStaffService({ context, storage });
  const themeService = A.themeService.createThemeService({ context, storage });
  const paletteService = A.paletteService.createPaletteService({ context, storage });
  const ticketPointsService = A.ticketPointsService.createTicketPointsService({ context, files, storage });
  const summaryHistory = A.summaryHistoryService.createSummaryHistoryService({ context, storage });
  const offlineService = A.offlineService.createOfflineService({ context, store, session, files, images, outputService });
  const telegramService = A.telegramService.createTelegramService({ context, session, storage, staffService, images, outputService, bot: telegramBot });

  // UI
  U.noticeBar.createNoticeBar({ root: $('#notices'), notices });
  U.themeToggle.createThemeToggle({ themeService });
  U.palettePicker.createPalettePicker({ paletteService });
  U.pointsDialog.createPointsDialog({ ticketPointsService });
  const viewer = U.imageViewer.createImageViewer({ outputService });
  const imageZone = U.imageZone.createImageZone({ images, clipboard, screenCapture, openViewer: viewer.open });
  const checklistView = U.checklistView.createChecklistView({ session, ticketService, images, imageZone });
  const smsForm = U.smsForm.createSmsForm({ context, session, smsService, imageZone });
  const form = U.ticketForm.createTicketForm({
    root: $('#form'), context, session, ticketService, passCaseService, imageZone, checklistView, smsForm,
    summaryCombo: U.summaryCombo.createSummaryCombo({ summaryHistory, ticketService }),
    categoryCombo: U.categoryCombo.createCategoryCombo({ context, session, ticketService, categories }),
    ideaList: U.ideaList.createIdeaList({ context, session, ticketService })
  });
  const shippingForm = U.shippingForm.createShippingForm({ root: $('#form'), context, session, shippingService });
  const reviewForm = U.reviewForm.createReviewForm({ root: $('#form'), context, session, reviewService, staffService });
  const passCaseForm = U.passCaseForm.createPassCaseForm({ root: $('#form'), context, session, passCaseService, imageZone, tagHistory, shopGrab });
  const activeForm = () => {   // 4 form dùng chung khu Nhập
    if (session.isReview()) return reviewForm;
    if (session.isPassCase()) return passCaseForm;
    return session.isShipping() ? shippingForm : form;
  };
  const picker = U.picker.createPicker({ root: $('#picker'), context, session, navigationService });
  const imagePanel = U.imagePanel.createImagePanel({ outputService, images, clipboard, openViewer: viewer.open });
  const telegramDialog = U.telegramDialog.createTelegramDialog({ session, telegramService, staffService, hidden: !!registry.app().telegram.hidden });
  const output = U.outputView.createOutputView({ context, outputService, clipboard, ticketFill, imagePanel, onRender: telegramDialog.renderButton });
  const header = U.header.createHeader({ context, session, viewService, ticketService, smsService, shippingService, reviewService, passCaseService, images, onShowOutput: output.render });
  const templateDialog = U.templateDialog.createTemplateDialog({ templateService, files });
  U.backupButtons.createBackupButtons({ backupService: A.backupService.createBackupService({ context, storage, files }) });
  const offlineDialog = U.offlineDialog.createOfflineDialog({ offlineService, tiers: context.app.offlineTiers });
  U.fillDialog.createFillDialog({ ticketFill, shopGrab });
  const paste = U.pasteHandler.installPasteHandler({ outputService, imageZone });
  const phoneService = A.phoneService.createPhoneService({
    context, storage, inbox: phoneInbox,
    isReady: () => !!paste.target(),
    onFile: (file) => imageZone.addFiles(paste.target(), [file])
  });
  const phoneEnabled = !registry.app().phoneUpload.hidden;
  if (phoneEnabled) {
    $('#phoneBtn').hidden = false;
    U.phoneButton.createPhoneButton({ phoneService, phoneDialog: U.phoneDialog.createPhoneDialog({ phoneService }) });
  }

  store.subscribe((change) => {
    notices.toggle('sessionSaveFailed', !repository.save(store.get()));
    if (change.view) { header.render(); return; }
    if (change.rebuild) { picker.render(); activeForm().build(change.focus); templateDialog.render(); offlineDialog.render(); output.render(); return; }
    activeForm().sync();
    output.schedule();
  });
  images.subscribe((key) => {
    imageZone.refresh(key);
    activeForm().sync();
    output.schedule();
    notices.checkStorage();
  });

  picker.render();
  activeForm().build();
  templateDialog.render();
  offlineDialog.render();
  header.render();
  output.render();
  notices.checkStorage();
  if (phoneEnabled) phoneService.resume();
  // personal:start
  const reportService = A.ticketReportService.createTicketReportService({ config: personal.report, storage, packer: I.textPacker.createTextPacker(), files });
  U.reportDialog.createReportDialog({ reportService, points: personal.report.points, openKey: personal.report.openKey, twoStaff: personal.report.twoStaff });
  reportService.closeFinishedMonths();
  // personal:end
})(window.TW);
