const STORAGE_KEY = "mawaziny-transactions-v1";
const COMMITMENTS_KEY = "mawaziny-commitments-v1";
const STORE_KEY = "mawaziny-store-v1";

const categories = {
  income: [
    { name: "راتب", color: "#35b48a" },
    { name: "عمل إضافي", color: "#7bcbb4" },
    { name: "استثمار", color: "#8a72dc" },
    { name: "أخرى", color: "#aab0c2" }
  ],
  expense: [
    { name: "سكن", color: "#5d75ce" },
    { name: "مأكولات", color: "#ef7b73" },
    { name: "مواصلات", color: "#f2b36f" },
    { name: "فواتير", color: "#8a72dc" },
    { name: "صحة", color: "#61a9ca" },
    { name: "ترفيه", color: "#d77fa7" },
    { name: "تسوق", color: "#7cb69a" },
    { name: "أقساط", color: "#5d75ce" },
    { name: "جمعيات", color: "#d77fa7" },
    { name: "أخرى", color: "#aab0c2" }
  ]
};

let transactions = loadTransactions();
let commitments = loadCommitments();
let storeItems = loadStoreItems();
let showAll = false;

// Old versions could create commitment expenses automatically. Remove only
// those generated records; user-entered expenses remain untouched.
const generatedCommitmentExpenses = transactions.filter((item) => item.commitmentId);
if (generatedCommitmentExpenses.length) {
  transactions = transactions.filter((item) => !item.commitmentId);
  saveTransactions();
}

const el = (id) => document.getElementById(id);
const monthFilter = el("monthFilter");
const modal = el("modal");
const form = el("transactionForm");

function loadTransactions() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

function loadCommitments() {
  try {
    const items = JSON.parse(localStorage.getItem(COMMITMENTS_KEY)) || [];
    return items.map((item) => ({
      ...item,
      paidSchedule: Array.isArray(item.paidSchedule)
        ? item.paidSchedule
        : createPaidSchedule(item.startMonth, item.paidMonths),
      paidDates: item.paidDates && typeof item.paidDates === "object"
        ? item.paidDates
        : {},
      dueDay: Number(item.dueDay) || 1
    }));
  } catch {
    return [];
  }
}

function createPaidSchedule(startMonth, paidMonths) {
  if (!startMonth || !paidMonths) return [];
  const [year, month] = startMonth.split("-").map(Number);
  return Array.from({ length: paidMonths }, (_, index) => {
    const date = new Date(year, month - 1 + index, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  });
}

function saveCommitments() {
  localStorage.setItem(COMMITMENTS_KEY, JSON.stringify(commitments));
}

function loadStoreItems() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveStoreItems() {
  localStorage.setItem(STORE_KEY, JSON.stringify(storeItems));
}

function formatMoney(amount) {
  return new Intl.NumberFormat("ar-EG", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0
  }).format(amount) + " ج.م";
}

function toMonthValue(date) {
  return date.slice(0, 7);
}

function formatDate(dateString) {
  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(dateString + "T12:00:00"));
}

function getCategory(categoryName) {
  for (const group of Object.values(categories)) {
    const found = group.find((item) => item.name === categoryName);
    if (found) return found;
  }
  return { name: categoryName || "أخرى", color: "#aab0c2" };
}

function updateCategoryOptions(type) {
  const select = el("categorySelect");
  select.innerHTML = categories[type].map((item) =>
    `<option value="${item.name}">${item.name}</option>`
  ).join("");
}

function openTransactionModal(type = "income") {
  modal.hidden = false;
  const radio = form.querySelector(`input[name="type"][value="${type}"]`);
  if (radio) radio.checked = true;
  updateCategoryOptions(type);
  el("titleLabel").textContent = type === "expense" ? "اتصرف في إيه؟" : "بيان الدخل";
  el("titleInput").placeholder = type === "expense" ? "مثال: أكل، مواصلات، فاتورة" : "مثال: راتب أو عمل إضافي";
  const today = new Date();
  const localDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  form.elements.date.value = localDate;
  el("titleInput").focus();
}

function filteredTransactions() {
  return transactions
    .filter((item) => !monthFilter.value || toMonthValue(item.date) === monthFilter.value)
    .sort((a, b) => b.date.localeCompare(a.date));
}

function render() {
  const items = filteredTransactions();
  const income = items.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amount, 0);
  const expense = items.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amount, 0);
  const savings = income - expense;

  const monthName = monthFilter.value
    ? new Intl.DateTimeFormat("ar-EG", { month: "long", year: "numeric" })
        .format(new Date(monthFilter.value + "-01T12:00:00"))
    : "كل الشهور";
  el("todayLabel").textContent = monthName;

  el("incomeTotal").textContent = formatMoney(income);
  el("expenseTotal").textContent = formatMoney(expense);
  el("savingsTotal").textContent = formatMoney(savings);
  el("chartTotal").textContent = formatMoney(expense);
  el("balanceTotal").textContent = formatMoney(savings);

  const balancePercent = income > 0 ? Math.max(0, Math.round((savings / income) * 100)) : 0;
  el("balancePercent").textContent = balancePercent + "%";
  el("balanceProgress").style.width = Math.min(100, balancePercent) + "%";
  el("balanceCopy").textContent = savings >= 0
    ? "المبلغ المتبقي بعد المصروفات والأقساط"
    : "المصروفات والالتزامات أعلى من الدخل هذا الشهر";

  renderChart(items);
  renderTransactions(items);
  renderMonthlyReport(items, income, expense, savings);
  renderCommitments();
  renderMonthlyCommitments();
  renderCommitmentAlert();
  renderExpensesSection(items);
  renderStore();
}

function renderMonthlyReport(items, income, expense, savings) {
  const monthName = monthFilter.value
    ? new Intl.DateTimeFormat("ar-EG", { month: "long", year: "numeric" })
        .format(new Date(monthFilter.value + "-01T12:00:00"))
    : "كل الشهور";

  el("reportTitle").textContent = "بيان شهر " + monthName;
  el("reportIncome").textContent = formatMoney(income);
  el("reportExpense").textContent = formatMoney(expense);
  el("reportNet").textContent = formatMoney(savings);
  el("reportCount").textContent = String(items.length);

  el("reportBody").innerHTML = items.length
    ? items.map((item) => `
      <tr>
        <td>${formatDate(item.date)}</td>
        <td>${escapeHtml(item.title)}</td>
        <td>${item.category}</td>
        <td>${item.type === "income" ? "دخل" : "مصروف"}</td>
        <td class="${item.type === "income" ? "amount-income" : "amount-expense"}">${item.type === "income" ? "+" : "-"} ${formatMoney(item.amount)}</td>
      </tr>
    `).join("")
    : `<tr><td colspan="5" style="text-align:center;color:var(--muted)">لا توجد حركات لهذا الشهر</td></tr>`;
}

function monthName(monthValue) {
  if (!monthValue) return "-";
  return new Intl.DateTimeFormat("ar-EG", { month: "long", year: "numeric" })
    .format(new Date(monthValue + "-01T12:00:00"));
}

function getMonthlyCommitmentsRemaining(selectedMonth) {
  if (!selectedMonth) return 0;
  return commitments.reduce((total, item) => {
    const schedule = getCommitmentSchedule(item);
    if (!schedule.includes(selectedMonth)) return total;
    const paidSchedule = item.paidSchedule || [];
    return paidSchedule.includes(selectedMonth)
      ? total
      : total + item.monthlyAmount;
  }, 0);
}

function renderCommitmentAlert() {
  const today = new Date();
  const todayMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const todayDay = today.getDate();
  const upcoming = commitments.filter((item) => {
    const schedule = getCommitmentSchedule(item);
    if (!schedule.includes(todayMonth)) return false;
    const paid = (item.paidSchedule || []).includes(todayMonth);
    if (paid) return false;
    const dueDay = Number(item.dueDay) || 1;
    return dueDay >= todayDay && dueDay <= todayDay + 7;
  });

  const alert = el("commitmentAlert");
  if (!upcoming.length) {
    alert.hidden = true;
    return;
  }

  const total = upcoming.reduce((sum, item) => sum + item.monthlyAmount, 0);
  alert.hidden = false;
  alert.innerHTML = `
    <span>تنبيه: يوجد ${upcoming.length} قسط أو جمعية مستحقًا خلال 7 أيام</span>
    <strong>${formatMoney(total)}</strong>
  `;
}

function calculateEndMonth(startMonth, totalMonths) {
  if (!startMonth || !totalMonths) return "-";
  const [year, month] = startMonth.split("-").map(Number);
  const end = new Date(year, month - 1 + totalMonths - 1, 1);
  return monthName(`${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}`);
}

function renderCommitments() {
  renderCommitmentList("installment", "installmentsList");
  renderCommitmentList("association", "associationsList");
  renderCommitmentsNav();
}

function renderCommitmentsNav() {
  const nav = el("commitmentsNav");
  nav.innerHTML = commitments.map((item) => `
    <button class="nav-item" data-open-commitment="${item.id}" title="${item.kind === "association" ? "جمعية" : "تقسيط"}: ${escapeHtml(item.name)}">
      <svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 11h4v2h-6V7h2v6Z"/></svg>
      <span>${escapeHtml(item.name)}</span>
    </button>
  `).join("");
}

function renderCommitmentList(kind, listId) {
  const list = el(listId);
  const items = commitments.filter((item) => item.kind === kind);

  list.innerHTML = items.length ? items.map((item) => {
    const paid = Math.min(
      item.paidSchedule ? item.paidSchedule.length : item.paidMonths,
      item.totalMonths
    );
    const remaining = item.totalMonths - paid;
    const percent = item.totalMonths ? Math.round((paid / item.totalMonths) * 100) : 0;
    return `
      <article class="commitment-card">
        <div class="commitment-card-header">
          <h3><button class="commitment-name-btn" data-open-commitment="${item.id}">${escapeHtml(item.name)}</button></h3>
          <button class="commitment-card-delete" data-delete-commitment="${item.id}" aria-label="حذف">×</button>
        </div>
        <div class="commitment-meta">
          <div><span>القسط الشهري</span><strong>${formatMoney(item.monthlyAmount)}</strong></div>
          <div><span>المتبقي</span><strong>${remaining} شهر</strong></div>
          <div><span>مسدد / الإجمالي</span><strong>${paid} / ${item.totalMonths} شهر</strong></div>
          <div><span>يخلص في</span><strong>${calculateEndMonth(item.startMonth, item.totalMonths)}</strong></div>
        </div>
        <div class="commitment-progress"><div style="width:${percent}%"></div></div>
        <div class="commitment-actions">
          <span>${percent}% مكتمل</span>
          ${remaining > 0
            ? `<button class="pay-month-btn" data-pay-commitment="${item.id}">تم سداد شهر</button>`
            : `<span>تم السداد بالكامل</span>`}
        </div>
      </article>
    `;
  }).join("") : `<div class="commitment-empty">لا توجد بيانات بعد</div>`;
}

function renderExpensesSection(items) {
  const expenses = items.filter((item) => item.type === "expense");
  const body = el("expensesBody");
  body.innerHTML = expenses.map((item) => `
    <tr>
      <td>${escapeHtml(item.title)}</td>
      <td>${item.category}</td>
      <td>${formatDate(item.date)}</td>
      <td class="amount-expense">- ${formatMoney(item.amount)}</td>
      <td><button class="delete-btn" data-delete-expense="${item.id}" aria-label="حذف">×</button></td>
    </tr>
  `).join("");
  el("expensesEmpty").hidden = expenses.length > 0;
  body.closest("table").hidden = expenses.length === 0;
}

function renderStore() {
  const list = el("storeList");
  const totalKinds = storeItems.length;
  const totalUnits = storeItems.reduce((sum, item) => sum + Number(item.quantity), 0);

  el("storeSummary").innerHTML = `
    <div><span>عدد الأصناف</span><strong>${totalKinds}</strong></div>
    <div><span>إجمالي الكميات</span><strong>${totalUnits}</strong></div>
    <div><span>حركات المخزن</span><strong>${storeItems.reduce((sum, item) => sum + (item.movements || []).length, 0)}</strong></div>
  `;

  list.innerHTML = storeItems.length
    ? storeItems.map((item) => `
      <article class="store-card">
        <div class="store-card-header">
          <h3><button class="commitment-name-btn" data-store-details="${item.id}">${escapeHtml(item.name)}</button></h3>
          <button class="store-delete" data-delete-store="${item.id}" aria-label="حذف الصنف">×</button>
        </div>
        <div class="store-quantity">${item.quantity} <span>${item.unit}</span></div>
        <div class="store-actions">
          <button data-store-move="${item.id}" data-movement="in">+ إدخال</button>
          <button data-store-move="${item.id}" data-movement="out">- إخراج</button>
        </div>
      </article>
    `).join("")
    : `<div class="commitment-empty" style="grid-column:1/-1">لا توجد أصناف في المخزن</div>`;
}

function renderMonthlyCommitments() {
  const selectedMonth = monthFilter.value;
  el("monthlyCommitmentsTitle").textContent = selectedMonth
    ? "مصاريف " + monthName(selectedMonth)
    : "مصاريف كل الشهور";

  const dueItems = commitments.filter((item) => {
    if (!selectedMonth) return true;
    const schedule = getCommitmentSchedule(item);
    return schedule.includes(selectedMonth);
  });

  let installmentsTotal = 0;
  let associationsTotal = 0;
  let remainingTotal = 0;

  el("monthlyCommitmentList").innerHTML = dueItems.length
    ? dueItems.map((item) => {
        const paidSchedule = item.paidSchedule || [];
        const paid = paidSchedule.includes(selectedMonth);
        const paidDate = (item.paidDates && item.paidDates[selectedMonth]) || "";

        if (item.kind === "installment") installmentsTotal += item.monthlyAmount;
        else associationsTotal += item.monthlyAmount;
        if (!paid) remainingTotal += item.monthlyAmount;

        return `
          <article class="monthly-commitment-item ${paid ? "paid" : ""}">
            <div>
              <h3>${escapeHtml(item.name)}</h3>
              <p>${item.kind === "installment" ? "تقسيط شركة" : "جمعية"}</p>
              ${paidDate ? `<p>تاريخ السداد: ${formatDate(paidDate)}</p>` : ""}
            </div>
            <strong>${formatMoney(item.monthlyAmount)}</strong>
            <span class="monthly-status ${paid ? "paid" : ""}">
              ${paid ? "✓ تم السداد" : "متبقي للسداد"}
            </span>
          </article>
        `;
      }).join("")
    : `<div class="commitment-empty" style="grid-column:1/-1">لا توجد أقساط أو جمعيات مستحقة في هذا الشهر</div>`;

  el("monthlyInstallmentsTotal").textContent = formatMoney(installmentsTotal);
  el("monthlyAssociationsTotal").textContent = formatMoney(associationsTotal);
  el("monthlyCommitmentsGrandTotal").textContent = formatMoney(remainingTotal);
}

function renderChart(items) {
  const expenses = items.filter((item) => item.type === "expense");
  const totals = {};
  expenses.forEach((item) => totals[item.category] = (totals[item.category] || 0) + item.amount);

  const total = expenses.reduce((sum, item) => sum + item.amount, 0);
  const entries = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  const chart = el("expenseChart");

  if (!total) {
    chart.style.background = "conic-gradient(#e9ebf3 0 100%)";
  } else {
    let cursor = 0;
    const stops = entries.map(([name, amount]) => {
      const start = cursor;
      cursor += (amount / total) * 100;
      return `${getCategory(name).color} ${start}% ${cursor}%`;
    });
    chart.style.background = `conic-gradient(${stops.join(", ")})`;
  }

  el("categoryLegend").innerHTML = entries.length
    ? entries.map(([name, amount]) => {
        const category = getCategory(name);
        return `
          <div class="legend-item">
            <span class="legend-dot" style="background:${category.color}"></span>
            <span class="legend-name">${name}</span>
            <span class="legend-value">${formatMoney(amount)}</span>
          </div>`;
      }).join("")
    : `<div class="legend-item"><span class="legend-dot" style="background:#e9ebf3"></span><span class="legend-name">لا توجد مصروفات</span></div>`;
}

function renderTransactions(items) {
  const visible = showAll ? items : items.slice(0, 6);
  const body = el("transactionsBody");
  const empty = el("emptyState");

  body.innerHTML = visible.map((item) => {
    const category = getCategory(item.category);
    const isIncome = item.type === "income";
    return `
      <tr>
        <td>${escapeHtml(item.title)}</td>
        <td>${isIncome ? "دخل" : "مصروف"}</td>
        <td><span class="category-badge"><i style="background:${category.color}"></i>${item.category}</span></td>
        <td>${formatDate(item.date)}</td>
        <td class="${isIncome ? "amount-income" : "amount-expense"}">${isIncome ? "+" : "-"} ${formatMoney(item.amount)}</td>
        <td><button class="delete-btn" data-id="${item.id}" aria-label="حذف">×</button></td>
      </tr>`;
  }).join("");

  empty.hidden = visible.length > 0;
  body.closest("table").hidden = visible.length === 0;
  el("showAll").hidden = items.length <= 6;
  el("showAll").textContent = showAll ? "عرض الأقل" : "عرض الكل";
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value;
  return div.innerHTML;
}

el("openModal").addEventListener("click", () => {
  openTransactionModal("income");
});

el("closeModal").addEventListener("click", () => modal.hidden = true);
modal.addEventListener("click", (event) => {
  if (event.target === modal) modal.hidden = true;
});

form.addEventListener("change", (event) => {
  if (event.target.name === "type") {
    const type = event.target.value;
    updateCategoryOptions(type);
    el("titleLabel").textContent = type === "expense" ? "اتصرف في إيه؟" : "بيان الدخل";
    el("titleInput").placeholder = type === "expense" ? "مثال: أكل، مواصلات، فاتورة" : "مثال: راتب أو عمل إضافي";
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const amount = Number(data.get("amount"));
  if (!amount || amount <= 0) return;

  transactions.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    type: data.get("type"),
    title: data.get("title").trim(),
    amount,
    date: data.get("date"),
    category: data.get("category")
  });

  saveTransactions();
  form.reset();
  updateCategoryOptions("income");
  modal.hidden = true;
  monthFilter.value = toMonthValue(transactions.at(-1).date);
  render();
});

el("transactionsBody").addEventListener("click", (event) => {
  const button = event.target.closest(".delete-btn");
  if (!button) return;
  transactions = transactions.filter((item) => item.id !== button.dataset.id);
  saveTransactions();
  render();
});

el("expensesBody").addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete-expense]");
  if (!button) return;
  transactions = transactions.filter((item) => item.id !== button.dataset.deleteExpense);
  saveTransactions();
  render();
});

el("showAll").addEventListener("click", () => {
  showAll = !showAll;
  render();
});

el("resetData").addEventListener("click", () => {
  if (!confirm("هل تريد حذف جميع الحركات المالية؟")) return;
  transactions = [];
  commitments = [];
  storeItems = [];
  saveTransactions();
  saveCommitments();
  saveStoreItems();
  render();
});

function showAppView(view) {
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.remove("active"));

  document.querySelectorAll("[data-nav-view]").forEach((button) => {
    if (button.dataset.navView === view) button.classList.add("active");
  });

  document.querySelectorAll(".app-view").forEach((panel) => {
    const panels = (panel.dataset.viewPanel || "").split(" ");
    panel.hidden = !panels.includes(view);
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
  localStorage.setItem("mawaziny-current-view", view);
}

document.querySelectorAll("[data-nav-view]").forEach((button) => {
  button.addEventListener("click", () => showAppView(button.dataset.navView));
});

document.querySelectorAll(".nav-item[data-open]").forEach((button) => {
  button.addEventListener("click", () => openTransactionModal(button.dataset.open));
});


const themeToggle = el("themeToggle");

function applyTheme(theme) {
  document.body.classList.toggle("dark", theme === "dark");
  themeToggle.querySelector("span").textContent = theme === "dark" ? "الوضع الفاتح" : "الوضع الغامق";
  themeToggle.setAttribute("aria-label", theme === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الغامق");
}

themeToggle.addEventListener("click", () => {
  const theme = document.body.classList.contains("dark") ? "light" : "dark";
  localStorage.setItem("mawaziny-theme", theme);
  applyTheme(theme);
});

monthFilter.addEventListener("change", render);

el("printReport").addEventListener("click", () => {
  window.print();
});

const commitmentModal = el("commitmentModal");
const commitmentForm = el("commitmentForm");

function openCommitmentModal(kind) {
  commitmentForm.reset();
  commitmentForm.elements.kind.value = kind;
  commitmentForm.elements.paidMonths.value = 0;
  const isAssociation = kind === "association";
  el("commitmentModalTitle").textContent = isAssociation ? "إضافة جمعية" : "إضافة تقسيط";
  el("commitmentNameLabel").textContent = isAssociation ? "اسم الجمعية" : "اسم الشركة";
  commitmentForm.elements.name.placeholder = isAssociation ? "مثال: جمعية الأسرة" : "مثال: شركة العربي";
  commitmentForm.elements.dueDay.value = 1;
  commitmentForm.elements.startMonth.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  commitmentModal.hidden = false;
  commitmentForm.elements.name.focus();
}

document.querySelectorAll("[data-open-installment]").forEach((button) => {
  button.addEventListener("click", () => openCommitmentModal("installment"));
});

document.querySelectorAll("[data-open-association]").forEach((button) => {
  button.addEventListener("click", () => openCommitmentModal("association"));
});

el("closeCommitmentModal").addEventListener("click", () => commitmentModal.hidden = true);
commitmentModal.addEventListener("click", (event) => {
  if (event.target === commitmentModal) commitmentModal.hidden = true;
});

commitmentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(commitmentForm);
  const totalMonths = Number(data.get("totalMonths"));
  const paidMonths = Number(data.get("paidMonths"));

  if (!totalMonths || paidMonths < 0 || paidMonths > totalMonths) return;

  commitments.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    kind: data.get("kind"),
    name: data.get("name").trim(),
    monthlyAmount: Number(data.get("monthlyAmount")),
    startMonth: data.get("startMonth"),
    totalMonths,
    paidMonths,
    paidSchedule: createPaidSchedule(data.get("startMonth"), paidMonths),
    paidDates: {},
    dueDay: Number(data.get("dueDay")) || 1
  });
  saveCommitments();
  commitmentModal.hidden = true;
  render();
});

el("commitmentsSection").addEventListener("click", (event) => {
  const deleteButton = event.target.closest("[data-delete-commitment]");
  const payButton = event.target.closest("[data-pay-commitment]");
  const openButton = event.target.closest("[data-open-commitment]");

  if (deleteButton) {
    if (!confirm("هل تريد حذف هذا الالتزام؟")) return;
    commitments = commitments.filter((item) => item.id !== deleteButton.dataset.deleteCommitment);
    saveCommitments();
    render();
  }

  if (payButton) {
    const item = commitments.find((entry) => entry.id === payButton.dataset.payCommitment);
    if (item && item.paidMonths < item.totalMonths) {
      const schedule = getCommitmentSchedule(item);
      const nextMonth = schedule.find((month) => !(item.paidSchedule || []).includes(month));
      if (nextMonth) openPaymentModal(item.id, nextMonth);
    }
  }

  if (openButton) openCommitmentDetails(openButton.dataset.openCommitment);
});

el("commitmentsNav").addEventListener("click", (event) => {
  const openButton = event.target.closest("[data-open-commitment]");
  if (openButton) openCommitmentDetails(openButton.dataset.openCommitment);
});

function getCommitmentSchedule(item) {
  const [year, month] = item.startMonth.split("-").map(Number);
  return Array.from({ length: item.totalMonths }, (_, index) => {
    const date = new Date(year, month - 1 + index, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  });
}

function syncCommitmentExpense(item, month, isPaid, paymentDate, addIfMissing = false) {
  const existing = transactions.find((entry) =>
    entry.commitmentId === item.id && entry.paidMonth === month
  );

  if (!isPaid) {
    if (existing) {
      transactions = transactions.filter((entry) => entry.id !== existing.id);
      saveTransactions();
    }
    return;
  }

  const transaction = {
    commitmentId: item.id,
    paidMonth: month,
    type: "expense",
    title: item.name + " - " + (item.kind === "association" ? "جمعية" : "قسط"),
    amount: item.monthlyAmount,
    date: paymentDate || month + "-01",
    category: item.kind === "association" ? "جمعيات" : "أقساط"
  };

  if (existing) {
    Object.assign(existing, transaction);
  } else if (addIfMissing) {
    transactions.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), ...transaction });
  }
  saveTransactions();
}

function openCommitmentDetails(id) {
  const item = commitments.find((entry) => entry.id === id);
  if (!item) return;

  const schedule = getCommitmentSchedule(item);
  const paidSchedule = item.paidSchedule || createPaidSchedule(item.startMonth, item.paidMonths);
  const paidDates = item.paidDates || {};
  const paid = paidSchedule.length;
  const remaining = item.totalMonths - paid;
  el("commitmentDetailEyebrow").textContent = item.kind === "association" ? "تفاصيل الجمعية" : "تفاصيل التقسيط";
  el("commitmentDetailTitle").textContent = item.name;
  el("commitmentDetailSummary").innerHTML = `
    <div><span>القسط الشهري</span><strong>${formatMoney(item.monthlyAmount)}</strong></div>
    <div><span>مسدد / المتبقي</span><strong>${paid} / ${remaining} شهر</strong></div>
    <div><span>يخلص في</span><strong>${calculateEndMonth(item.startMonth, item.totalMonths)}</strong></div>
    <div><span>يوم السداد</span><strong>يوم ${Number(item.dueDay) || 1} من كل شهر</strong></div>
  `;
  el("commitmentDetailSchedule").innerHTML = schedule.map((month) => {
    const isPaid = paidSchedule.includes(month);
    return `
      <article class="detail-month-card ${isPaid ? "paid" : ""}">
        <div>
          <h3>${monthName(month)}</h3>
          <p>${formatMoney(item.monthlyAmount)}</p>
          ${isPaid
            ? `<label class="schedule-month-date"><span>تاريخ السداد</span><input type="date" value="${paidDates[month] || ""}" data-detail-payment-date="${month}" /></label>`
            : `<span class="detail-month-status">غير مسدد</span>`}
        </div>
        ${isPaid
          ? `<span class="detail-month-status paid">✓ تم السداد</span>`
          : `<button type="button" class="pay-month-schedule" data-detail-confirm-payment="${month}">تأكيد سداد الشهر</button>`}
      </article>
    `;
  }).join("");
  el("commitmentDetailSchedule").dataset.commitmentId = id;

  document.querySelectorAll(".app-view").forEach((panel) => panel.hidden = true);
  el("commitmentDetailPage").hidden = false;
  document.querySelectorAll(".nav-item").forEach((button) => button.classList.remove("active"));
  const nav = document.querySelector(`[data-nav-view="${item.kind === "association" ? "associations" : "installments"}"]`);
  if (nav) nav.classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

el("closeCommitmentDetails").addEventListener("click", () => {
  el("commitmentDetailsModal").hidden = true;
});

el("commitmentDetailsModal").addEventListener("click", (event) => {
  if (event.target === el("commitmentDetailsModal")) {
    el("commitmentDetailsModal").hidden = true;
  }
});

const paymentModal = el("paymentModal");
const paymentForm = el("paymentForm");

function openPaymentModal(commitmentId, month) {
  const item = commitments.find((entry) => entry.id === commitmentId);
  if (!item) return;
  paymentForm.reset();
  paymentForm.elements.commitmentId.value = commitmentId;
  paymentForm.elements.month.value = month;
  el("paymentModalTitle").textContent = item.kind === "association" ? "تسجيل سداد جمعية" : "تسجيل سداد قسط";
  el("paymentSummary").innerHTML = `
    <div><span>الاسم</span><strong>${escapeHtml(item.name)}</strong></div>
    <div><span>الشهر المستحق</span><strong>${monthName(month)}</strong></div>
    <div><span>المبلغ</span><strong>${formatMoney(item.monthlyAmount)}</strong></div>
  `;
  const monthParts = month.split("-");
  const dueDay = String(Number(item.dueDay) || 1).padStart(2, "0");
  paymentForm.elements.paymentDate.value = `${monthParts[0]}-${monthParts[1]}-${dueDay}`;
  paymentModal.hidden = false;
}

el("closePaymentModal").addEventListener("click", () => paymentModal.hidden = true);
paymentModal.addEventListener("click", (event) => {
  if (event.target === paymentModal) paymentModal.hidden = true;
});

paymentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(paymentForm);
  const item = commitments.find((entry) => entry.id === data.get("commitmentId"));
  const month = data.get("month");
  const paymentDate = data.get("paymentDate");
  if (!item || !month || !paymentDate) return;

  const paidSchedule = item.paidSchedule || [];
  if (!paidSchedule.includes(month)) paidSchedule.push(month);
  item.paidSchedule = paidSchedule;
  item.paidMonths = paidSchedule.length;
  item.paidDates = item.paidDates || {};
  item.paidDates[month] = paymentDate;

  syncCommitmentExpense(item, month, true, paymentDate, true);
  saveCommitments();
  saveTransactions();
  paymentModal.hidden = true;
  render();
  openCommitmentDetails(item.id);
});

el("monthSchedule").addEventListener("change", (event) => {
  const checkbox = event.target.closest("[data-schedule-month]");
  const item = commitments.find((entry) => entry.id === el("monthSchedule").dataset.commitmentId);
  if (!item) return;

  const dateInput = event.target.closest("[data-payment-date]");
  if (dateInput) {
    item.paidDates = item.paidDates || {};
    item.paidDates[dateInput.dataset.paymentDate] = dateInput.value;
    saveCommitments();
    syncCommitmentExpense(item, dateInput.dataset.paymentDate, true, dateInput.value);
    render();
    return;
  }

  if (!checkbox) return;
  if (checkbox.checked) {
    checkbox.checked = false;
    openPaymentModal(item.id, checkbox.dataset.scheduleMonth);
  } else {
    if (confirm("هل تريد إلغاء تسجيل هذه الدفعة وإزالة المصروف المرتبط بها؟")) {
      let paidSchedule = (item.paidSchedule || []).filter((month) => month !== checkbox.dataset.scheduleMonth);
      item.paidSchedule = paidSchedule;
      item.paidMonths = paidSchedule.length;
      if (item.paidDates) delete item.paidDates[checkbox.dataset.scheduleMonth];
      syncCommitmentExpense(item, checkbox.dataset.scheduleMonth, false);
      saveCommitments();
      render();
      openCommitmentDetails(item.id);
    } else {
      checkbox.checked = true;
    }
  }
});

el("monthSchedule").addEventListener("click", (event) => {
  const button = event.target.closest("[data-confirm-payment]");
  if (!button) return;
  const item = commitments.find((entry) => entry.id === el("monthSchedule").dataset.commitmentId);
  if (item) openPaymentModal(item.id, button.dataset.confirmPayment);
});

el("commitmentDetailSchedule").addEventListener("click", (event) => {
  const button = event.target.closest("[data-detail-confirm-payment]");
  if (!button) return;
  const item = commitments.find((entry) => entry.id === el("commitmentDetailSchedule").dataset.commitmentId);
  if (item) openPaymentModal(item.id, button.dataset.detailConfirmPayment);
});

el("commitmentDetailSchedule").addEventListener("change", (event) => {
  const dateInput = event.target.closest("[data-detail-payment-date]");
  if (!dateInput) return;
  const item = commitments.find((entry) => entry.id === el("commitmentDetailSchedule").dataset.commitmentId);
  if (!item) return;
  item.paidDates = item.paidDates || {};
  item.paidDates[dateInput.dataset.detailPaymentDate] = dateInput.value;
  syncCommitmentExpense(item, dateInput.dataset.detailPaymentDate, true, dateInput.value);
  saveCommitments();
  saveTransactions();
  render();
});

el("backFromCommitment").addEventListener("click", () => {
  const active = document.querySelector("[data-nav-view].active");
  showAppView(active?.dataset.navView || "installments");
});

const storeModal = el("storeModal");
const storeItemForm = el("storeItemForm");
const storeMovementModal = el("storeMovementModal");
const storeMovementForm = el("storeMovementForm");

el("openStoreModal").addEventListener("click", () => {
  storeItemForm.reset();
  storeItemForm.elements.id.value = "";
  el("storeModalTitle").textContent = "إضافة صنف للمخزن";
  storeModal.hidden = false;
  storeItemForm.elements.name.focus();
});

el("closeStoreModal").addEventListener("click", () => storeModal.hidden = true);
storeModal.addEventListener("click", (event) => {
  if (event.target === storeModal) storeModal.hidden = true;
});

storeItemForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(storeItemForm);
  const id = data.get("id");
  const name = data.get("name").trim();
  const quantity = Number(data.get("quantity"));
  const unit = data.get("unit");

  if (!name || quantity < 0) return;
  if (id) {
    const item = storeItems.find((entry) => entry.id === id);
    if (item) Object.assign(item, { name, quantity, unit });
  } else {
    storeItems.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name,
      quantity,
      unit,
      movements: []
    });
  }
  saveStoreItems();
  storeModal.hidden = true;
  renderStore();
});

let activeStoreId = null;

function openStoreDetails(id) {
  const item = storeItems.find((entry) => entry.id === id);
  if (!item) return;
  activeStoreId = id;
  el("storeDetailTitle").textContent = item.name;
  el("storeDetailSummary").innerHTML = `
    <div><span>الكمية المتاحة</span><strong>${item.quantity} ${item.unit}</strong></div>
    <div><span>عدد الحركات</span><strong>${(item.movements || []).length}</strong></div>
  `;

  const movements = [...(item.movements || [])].sort((a, b) => b.date.localeCompare(a.date));
  el("storeDetailHistory").innerHTML = movements.length
    ? movements.map((movement) => `
      <div class="store-history-item ${movement.type}">
        <div>
          <strong>${movement.type === "in" ? "إدخال" : "إخراج"} ${movement.quantity} ${item.unit}</strong>
          ${movement.note ? `<span><br>${escapeHtml(movement.note)}</span>` : ""}
        </div>
        <span>${formatDate(movement.date)}</span>
      </div>
    `).join("")
    : `<div class="commitment-empty">لا توجد حركات مسجلة لهذا الصنف</div>`;
  document.querySelectorAll(".app-view").forEach((panel) => panel.hidden = true);
  el("storeDetailPage").hidden = false;
  document.querySelectorAll(".nav-item").forEach((button) => button.classList.remove("active"));
  const nav = document.querySelector('[data-nav-view="store"]');
  if (nav) nav.classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

el("closeStoreDetails").addEventListener("click", () => el("storeDetailsModal").hidden = true);
el("storeDetailsModal").addEventListener("click", (event) => {
  if (event.target === el("storeDetailsModal")) el("storeDetailsModal").hidden = true;
});

function openActiveStoreMovement(movement) {
  const item = storeItems.find((entry) => entry.id === activeStoreId);
  if (!item) return;
  el("storeDetailsModal").hidden = true;
  storeMovementForm.reset();
  storeMovementForm.elements.id.value = item.id;
  storeMovementForm.elements.movement.value = movement;
  const today = new Date();
  storeMovementForm.elements.date.value =
    new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  el("storeMovementTitle").textContent = `${item.name}: إدخال أو إخراج`;
  storeMovementModal.hidden = false;
}

el("storeDetailIn").addEventListener("click", () => openActiveStoreMovement("in"));
el("storeDetailOut").addEventListener("click", () => openActiveStoreMovement("out"));

el("backFromStore").addEventListener("click", () => showAppView("store"));

el("storeList").addEventListener("click", (event) => {
  const detailsButton = event.target.closest("[data-store-details]");
  if (detailsButton) {
    openStoreDetails(detailsButton.dataset.storeDetails);
    return;
  }

  const deleteButton = event.target.closest("[data-delete-store]");
  if (deleteButton) {
    if (!confirm("هل تريد حذف هذا الصنف وحركاته؟")) return;
    storeItems = storeItems.filter((item) => item.id !== deleteButton.dataset.deleteStore);
    saveStoreItems();
    renderStore();
    return;
  }

  const moveButton = event.target.closest("[data-store-move]");
  if (moveButton) {
    const item = storeItems.find((entry) => entry.id === moveButton.dataset.storeMove);
    if (!item) return;
    storeMovementForm.reset();
    storeMovementForm.elements.id.value = item.id;
    storeMovementForm.elements.movement.value = moveButton.dataset.movement;
    const today = new Date();
    storeMovementForm.elements.date.value =
      new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    el("storeMovementTitle").textContent = `${item.name}: إدخال أو إخراج`;
    storeMovementModal.hidden = false;
  }
});

el("closeStoreMovementModal").addEventListener("click", () => storeMovementModal.hidden = true);
storeMovementModal.addEventListener("click", (event) => {
  if (event.target === storeMovementModal) storeMovementModal.hidden = true;
});

storeMovementForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(storeMovementForm);
  const item = storeItems.find((entry) => entry.id === data.get("id"));
  const quantity = Number(data.get("quantity"));
  if (!item || quantity <= 0) return;

  if (data.get("movement") === "out" && quantity > item.quantity) {
    alert("الكمية المطلوبة أكبر من المتاح في المخزن");
    return;
  }

  item.quantity = data.get("movement") === "in"
    ? item.quantity + quantity
    : item.quantity - quantity;
  item.movements = item.movements || [];
  item.movements.push({
    type: data.get("movement"),
    quantity,
    date: data.get("date"),
    note: data.get("note").trim()
  });
  saveStoreItems();
  storeMovementModal.hidden = true;
  renderStore();
  renderMonthlyCommitments();
});

const sidebarToggle = el("sidebarToggle");

function applySidebarState(collapsed) {
  document.body.classList.toggle("sidebar-collapsed", collapsed);
  sidebarToggle.setAttribute(
    "aria-label",
    collapsed ? "فتح القائمة الجانبية" : "طي القائمة الجانبية"
  );
  sidebarToggle.title = collapsed ? "فتح القائمة" : "طي القائمة";
}

sidebarToggle.addEventListener("click", () => {
  const collapsed = !document.body.classList.contains("sidebar-collapsed");
  localStorage.setItem("mawaziny-sidebar", collapsed ? "collapsed" : "expanded");
  applySidebarState(collapsed);
});

const today = new Date();
monthFilter.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;

updateCategoryOptions("income");
applyTheme(localStorage.getItem("mawaziny-theme") === "dark" ? "dark" : "light");
applySidebarState(localStorage.getItem("mawaziny-sidebar") === "collapsed");
render();
showAppView(localStorage.getItem("mawaziny-current-view") || "dashboard");
