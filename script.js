const step1Form = document.getElementById("step1Form");
const formMessage = document.getElementById("formMessage");
const step1Screen = document.getElementById("step1Screen");
const loadingScreen = document.getElementById("loadingScreen");
const step2Screen = document.getElementById("step2Screen");

const analysisSummary = document.getElementById("analysisSummary");
const diagnosisContent = document.getElementById("diagnosisContent");
const consultingText = document.getElementById("consultingText");
const trajectoryStatus = document.getElementById("trajectoryStatus");

const transactionForm = document.getElementById("transactionForm");
const transactionLabel = document.getElementById("transactionLabel");
const transactionAmount = document.getElementById("transactionAmount");
const typeExpenseBtn = document.getElementById("typeExpenseBtn");
const typeIncomeBtn = document.getElementById("typeIncomeBtn");
const transactionMessage = document.getElementById("transactionMessage");
const transactionHistoryList = document.getElementById("transactionHistoryList");
const salaryDaySelect = document.getElementById("salaryDay");

// 여기에 본인의 OpenAI API 키를 입력하세요.
// 보안을 위해 실제 서비스에서는 서버 환경변수로 관리하세요.
const OPENAI_API_KEY = "";
const OPENAI_MODEL = "gpt-4.1-mini";

const appState = {
	input: null,
	initialAssets: 0,
	monthlyIncome: 0,
	salaryDay: null,
	targetAssets: 0,
	targetDate: null,
	timeline: [],
	transactions: [],
	currentTransactionType: "expense",
	financialState: null,
	gptDiagnosis: ""
};

function toNumber(value) {
	const parsed = Number(value);
	return Number.isNaN(parsed) ? null : parsed;
}

function formatWon(value) {
	return `${Math.round(value).toLocaleString("ko-KR")}원`;
}

function formatDateISO(date) {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

function startOfLocalDay(date) {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date, days) {
	const next = new Date(date);
	next.setDate(next.getDate() + days);
	return next;
}

function formatDateKorean(date) {
	return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;
}

function formatMonthKorean(date) {
	return `${date.getFullYear()}년 ${String(date.getMonth() + 1).padStart(2, "0")}월`;
}

function formatDateTimeKorean(date) {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	const hh = String(date.getHours()).padStart(2, "0");
	const mm = String(date.getMinutes()).padStart(2, "0");
	return `${y}-${m}-${d} ${hh}:${mm}`;
}

function getDaysUntilNextSalaryDay(baseDate, salaryDay) {
	if (!salaryDay || salaryDay < 1 || salaryDay > 31) {
		return null;
	}

	const today = startOfLocalDay(baseDate);
	const year = today.getFullYear();
	const month = today.getMonth();
	const lastDayThisMonth = new Date(year, month + 1, 0).getDate();
	const thisMonthSalaryDay = Math.min(salaryDay, lastDayThisMonth);
	let nextSalaryDate = new Date(year, month, thisMonthSalaryDay);

	if (nextSalaryDate.getTime() < today.getTime()) {
		const nextMonthDate = new Date(year, month + 1, 1);
		const nextYear = nextMonthDate.getFullYear();
		const nextMonth = nextMonthDate.getMonth();
		const lastDayNextMonth = new Date(nextYear, nextMonth + 1, 0).getDate();
		const nextMonthSalaryDay = Math.min(salaryDay, lastDayNextMonth);
		nextSalaryDate = new Date(nextYear, nextMonth, nextMonthSalaryDay);
	}

	const diffMs = nextSalaryDate.getTime() - today.getTime();
	return Math.max(Math.ceil(diffMs / (1000 * 60 * 60 * 24)), 0);
}

function getRecentTransactionSummary(days = 14) {
	const today = startOfLocalDay(new Date());
	const startDate = addDays(today, -(days - 1));

	const recent = appState.transactions.filter((tx) => {
		const txDate = startOfLocalDay(new Date(tx.date));
		return txDate.getTime() >= startDate.getTime() && txDate.getTime() <= today.getTime();
	});

	const recentIncomeTx = recent.filter((tx) => tx.type === "income");
	const recentExpenseTx = recent.filter((tx) => tx.type === "expense");

	const recentIncome = recentIncomeTx.reduce((sum, tx) => sum + tx.amount, 0);
	const recentExpense = recentExpenseTx.reduce((sum, tx) => sum + tx.amount, 0);

	const topExpense = [...recentExpenseTx].sort((a, b) => b.amount - a.amount)[0] || null;
	const topIncome = [...recentIncomeTx].sort((a, b) => b.amount - a.amount)[0] || null;

	return {
		days,
		recentIncome,
		recentExpense,
		recentNet: recentIncome - recentExpense,
		recentExpenseCount: recentExpenseTx.length,
		recentIncomeCount: recentIncomeTx.length,
		topExpense,
		topIncome
	};
}

function buildRuleBasedDiagnosis(plan) {
	const achievementRate = plan.achievementRate || 0;
	const gapAmount = Math.max(plan.gapAmount || 0, 0);
	const monthlySalary = appState.monthlyIncome || 0;
	const salaryDay = appState.salaryDay;
	const daysUntilSalary = getDaysUntilNextSalaryDay(new Date(), salaryDay);
	const recent = getRecentTransactionSummary(14);
	const monthsToCloseBySalary = monthlySalary > 0 ? gapAmount / monthlySalary : Infinity;

	let currentSituation = "";
	if (achievementRate >= 100) {
		currentSituation = "목표 자산을 이미 달성했습니다. 현재는 유지·안정화 전략이 핵심입니다.";
	} else if (achievementRate >= 75) {
		currentSituation = "목표 자산에 근접한 상위 구간입니다. 지출 변동만 안정적으로 관리하면 유리합니다.";
	} else if (achievementRate >= 40) {
		currentSituation = "중간 달성 구간입니다. 수입 대비 지출 통제가 성과를 좌우하는 단계입니다.";
	} else {
		currentSituation = "초기 달성 구간입니다. 월급 주기 중심의 보수적 현금흐름 관리가 우선입니다.";
	}

	let gapInsight = "";
	if (gapAmount <= 0) {
		gapInsight = "남은 부족 금액이 없습니다.";
	} else if (monthsToCloseBySalary <= 3) {
		gapInsight = `부족 금액 ${formatWon(gapAmount)}은 월급 기준 약 ${monthsToCloseBySalary.toFixed(1)}개월 규모로, 단기 달성 가능성이 높습니다.`;
	} else if (monthsToCloseBySalary <= 8) {
		gapInsight = `부족 금액 ${formatWon(gapAmount)}은 월급 기준 약 ${monthsToCloseBySalary.toFixed(1)}개월 규모로, 계획 유지가 중요합니다.`;
	} else {
		gapInsight = `부족 금액 ${formatWon(gapAmount)}은 월급 기준 약 ${monthsToCloseBySalary.toFixed(1)}개월 규모로, 지출 절감과 추가 수입 확보가 필요합니다.`;
	}

	let salaryCycleInsight = "";
	if (!salaryDay || daysUntilSalary === null) {
		salaryCycleInsight = "월급 수령일 정보가 없어 급여 사이클 정밀 분석이 제한됩니다.";
	} else if (daysUntilSalary === 0) {
		salaryCycleInsight = `오늘은 월급 수령일(${salaryDay}일)입니다. 유입 자금의 선저축 배분이 가장 효과적인 시점입니다.`;
	} else if (daysUntilSalary <= 4) {
		salaryCycleInsight = `다음 월급일까지 ${daysUntilSalary}일 남았습니다. 급여 유입 전까지 지출 최소화 전략이 유효합니다.`;
	} else if (daysUntilSalary <= 10) {
		salaryCycleInsight = `다음 월급일까지 ${daysUntilSalary}일 남았습니다. 고정지출 외 변동지출을 보수적으로 운영하세요.`;
	} else {
		salaryCycleInsight = `다음 월급일까지 ${daysUntilSalary}일 남았습니다. 급여 유입 전 중간 점검 구간으로 예산 이탈 여부를 확인하세요.`;
	}

	let flowInsight = "";
	if (recent.recentExpenseCount === 0 && recent.recentIncomeCount === 0) {
		flowInsight = `최근 ${recent.days}일 거래 데이터가 없습니다.`;
	} else if (recent.recentExpense > recent.recentIncome * 1.3 && recent.recentExpense > 0) {
		flowInsight = `최근 ${recent.days}일 지출(${formatWon(recent.recentExpense)})이 수입(${formatWon(recent.recentIncome)})을 크게 상회합니다.`;
	} else if (recent.recentNet > 0) {
		flowInsight = `최근 ${recent.days}일 순현금흐름이 +${formatWon(recent.recentNet)}로 양호합니다.`;
	} else if (recent.recentNet < 0) {
		flowInsight = `최근 ${recent.days}일 순현금흐름이 -${formatWon(Math.abs(recent.recentNet))}로 관리가 필요합니다.`;
	} else {
		flowInsight = `최근 ${recent.days}일 수입과 지출이 균형 상태입니다.`;
	}

	const recommendation = [];

	if (recent.topExpense) {
		recommendation.push(`고액 지출 1순위(${recent.topExpense.label}, ${formatWon(recent.topExpense.amount)})에 상한선을 설정하세요.`);
	}

	if (gapAmount > 0 && monthlySalary > 0) {
		const suggestedAutoSaving = Math.max(Math.round(monthlySalary * 0.25), Math.round(plan.monthlyRequiredSaving || 0));
		recommendation.push(`월급일(${salaryDay || "미설정"}일) 당일 자동저축을 ${formatWon(suggestedAutoSaving)}로 설정해 목표 자금을 선확보하세요.`);
	}

	if (daysUntilSalary !== null && daysUntilSalary <= 7) {
		recommendation.push("다음 월급 전까지 변동지출은 필수 항목 중심으로 제한하세요.");
	} else {
		recommendation.push("최근 2주 순현금흐름이 유지되도록 주간 지출 상한을 미리 고정하세요.");
	}

	if (recent.topIncome) {
		recommendation.push(`최근 수입 항목(${recent.topIncome.label}, ${formatWon(recent.topIncome.amount)})의 일부를 목표 자산 계좌로 즉시 이체하세요.`);
	}

	return `1. 현재 상황
현재 달성률은 ${achievementRate.toFixed(1)}%이며 ${currentSituation}
${gapInsight}

2. 목표 달성 가능성
${flowInsight}
${salaryCycleInsight}

3. 예상 달성일
예상 달성일: ${plan.estimatedAchievementDate}

4. AI 추천 전략
${recommendation.slice(0, 4).map((item) => `- ${item}`).join("\n")}`;
}

function getMonthsDiff(startDate, endDate) {
	const years = endDate.getFullYear() - startDate.getFullYear();
	const months = endDate.getMonth() - startDate.getMonth();
	const total = years * 12 + months;
	return Math.max(total + 1, 1);
}

function buildTimeline(startDate, endDate) {
	const points = [];
	let cursor = startOfLocalDay(startDate);
	const end = startOfLocalDay(endDate);

	while (cursor.getTime() <= end.getTime()) {
		points.push(new Date(cursor));
		cursor = addDays(cursor, 1);
	}

	return points;
}

function getTimelineIndexByKey(timeline, key) {
	return timeline.findIndex((date) => formatDateISO(date) === key);
}

function buildDailySeries(timeline, startAssets, targetAssets, targetDate) {
	const txByDay = new Map();

	for (const tx of appState.transactions) {
		const key = formatDateISO(startOfLocalDay(new Date(tx.date)));
		const current = txByDay.get(key) || { delta: 0, income: [], expense: [] };
		if (tx.type === "income") {
			current.delta += tx.amount;
			current.income.push(`${tx.label} ${formatWon(tx.amount)}`);
		} else {
			current.delta -= tx.amount;
			current.expense.push(`${tx.label} ${formatWon(tx.amount)}`);
		}
		txByDay.set(key, current);
	}

	const actualLine = [];
	const targetLine = [];
	const spendingByDay = [];
	const incomeByDay = [];
	const spendingDetailByDay = [];
	const incomeDetailByDay = [];
	let running = startAssets;
	let latestActivityIndex = 0;
	const targetDayKey = formatDateISO(targetDate);

	for (let i = 0; i < timeline.length; i += 1) {
		const key = formatDateISO(timeline[i]);
		const dayTx = txByDay.get(key);

		if (dayTx) {
			running += dayTx.delta;
			latestActivityIndex = i;
			spendingByDay[i] = Math.abs(dayTx.delta < 0 ? dayTx.delta : 0);
			incomeByDay[i] = dayTx.delta > 0 ? dayTx.delta : 0;
			spendingDetailByDay[i] = dayTx.expense.join(", ") || "없음";
			incomeDetailByDay[i] = dayTx.income.join(", ") || "없음";
		} else {
			spendingByDay[i] = 0;
			incomeByDay[i] = 0;
			spendingDetailByDay[i] = "없음";
			incomeDetailByDay[i] = "없음";
	}

		actualLine.push(Math.max(running, 0));

		if (key > targetDayKey) {
			targetLine.push(null);
		} else {
			const ratio = i / Math.max(timeline.length - 1, 1);
			targetLine.push(startAssets + (targetAssets - startAssets) * ratio);
		}
	}

	return {
		actualLine,
		targetLine,
		latestActivityIndex,
		spendingByDay,
		incomeByDay,
		spendingDetailByDay,
		incomeDetailByDay
	};
}

function summarizeTransactions() {
	let totalIncome = 0;
	let totalExpense = 0;

	for (const tx of appState.transactions) {
		if (tx.type === "income") {
			totalIncome += tx.amount;
		} else {
			totalExpense += tx.amount;
		}
	}

	return {
		totalIncome,
		totalExpense,
		latestAssets: appState.initialAssets + totalIncome - totalExpense
	};
}

function calculatePlan() {
	const { input, monthlyIncome, targetAssets } = appState;
	const timeline = appState.timeline && appState.timeline.length > 0
		? appState.timeline
		: buildTimeline(new Date(input.currentDate), new Date(input.targetDate));
	appState.timeline = timeline;
	const startDate = startOfLocalDay(new Date(input.currentDate));
	const targetDate = startOfLocalDay(new Date(input.targetDate));
	const daysLeft = Math.max(Math.ceil((targetDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)), 1);
	const weeksLeft = Math.max(Math.ceil(daysLeft / 7), 1);
	const monthsLeft = Math.max(getMonthsDiff(startDate, targetDate), 1);
	const totals = summarizeTransactions();

	let endDate = targetDate;
	let series = buildDailySeries(timeline, appState.initialAssets, targetAssets, targetDate);
	let currentIndex = series.latestActivityIndex;
	let currentAssets = totals.latestAssets;
	let gapAmount = Math.max(targetAssets - currentAssets, 0);

	const requiredMonthlySaving = gapAmount / monthsLeft;
	const requiredWeeklySaving = gapAmount / weeksLeft;
	const currentAchievementRate = targetAssets > 0 ? Math.min((currentAssets / targetAssets) * 100, 100) : 0;

	let goalStatus = "높음";
	if (requiredMonthlySaving > monthlyIncome * 0.8) {
		goalStatus = "낮음";
	} else if (requiredMonthlySaving > monthlyIncome * 0.45) {
		goalStatus = "보통";
	}

	const forecastWindow = Math.min(currentIndex, 14);
	const forecastStartIndex = Math.max(currentIndex - forecastWindow, 0);
	const forecastStartValue = series.actualLine[forecastStartIndex] ?? appState.initialAssets;
	const forecastEndValue = series.actualLine[currentIndex] ?? appState.initialAssets;
	const dailyTrend = forecastWindow > 0 ? (forecastEndValue - forecastStartValue) / forecastWindow : 0;

	let estimatedDate = "예상 불가";
	let achievementIndex = -1;
	let predictedDate = null;

	if (currentAssets >= targetAssets) {
		estimatedDate = formatDateISO(timeline[currentIndex] || startDate);
		achievementIndex = currentIndex;
	} else if (dailyTrend > 0) {
		const daysToGoal = Math.ceil((targetAssets - currentAssets) / dailyTrend);
		predictedDate = addDays(timeline[currentIndex] || startDate, daysToGoal);
		estimatedDate = formatDateISO(predictedDate);
		const targetTime = targetDate.getTime();
		if (predictedDate.getTime() > targetTime) {
			endDate = predictedDate;
			timeline.length = 0;
			timeline.push(...buildTimeline(startDate, endDate));
			series = buildDailySeries(timeline, appState.initialAssets, targetAssets, targetDate);
			currentIndex = series.latestActivityIndex;
			currentAssets = totals.latestAssets;
			gapAmount = Math.max(targetAssets - currentAssets, 0);
			achievementIndex = getTimelineIndexByKey(timeline, formatDateISO(predictedDate));
		} else {
			achievementIndex = getTimelineIndexByKey(timeline, formatDateISO(predictedDate));
		}
	}

	const targetValueAtCurrent = series.targetLine[currentIndex] ?? targetAssets;
	const actualValueAtCurrent = totals.latestAssets;
	const difference = actualValueAtCurrent - targetValueAtCurrent;
	const tolerance = Math.max(targetAssets * 0.002, 10000);
	let comparisonStatus = "동일";
	if (difference > tolerance) {
		comparisonStatus = "앞섬";
	} else if (difference < -tolerance) {
		comparisonStatus = "뒤처짐";
	}

	const actualMarkerIndex = currentIndex;
	const achievementMarkerIndex = achievementIndex;

	appState.plan = {
		startDate,
		daysLeft,
		weeksLeft,
		monthsLeft,
		currentAssets: actualValueAtCurrent,
		startingAssets: appState.initialAssets,
		gapAmount,
		missingAmount: gapAmount,
		requiredMonthlySaving,
		requiredWeeklySaving,
		distanceFromTarget: difference,
		achievementRate: currentAchievementRate,
		currentAchievementRate,
		goalStatus,
		comparisonStatus,
		targetLine: series.targetLine,
		actualLine: series.actualLine,
		actualMarkerIndex,
		achievementMarkerIndex,
		estimatedDate,
		targetDate,
		spendingByMonth: series.spendingByDay,
		incomeByMonth: series.incomeByDay,
		spendingDetailByMonth: series.spendingDetailByDay,
		incomeDetailByMonth: series.incomeDetailByDay,
		dailyLabels: timeline.map((d) => formatDateISO(d)),
		totalIncome: totals.totalIncome,
		totalExpense: totals.totalExpense,
		latestAssets: totals.latestAssets,
		monthlyRequiredSaving: requiredMonthlySaving,
		weeklyRequiredSaving: requiredWeeklySaving,
		estimatedAchievementDate: estimatedDate,
		goalProbability: goalStatus
	};
}

function renderAnalysis() {
	const { plan } = appState;
	analysisSummary.innerHTML = `
		<div class="summary-item"><strong>현재 자산</strong>${formatWon(plan.currentAssets)}</div>
		<div class="summary-item"><strong>목표 자산</strong>${formatWon(appState.targetAssets)}</div>
		<div class="summary-item"><strong>부족 금액</strong>${formatWon(plan.gapAmount)}</div>
		<div class="summary-item"><strong>현재 달성률</strong>${plan.achievementRate.toFixed(1)}%</div>
		<div class="summary-item"><strong>예상 달성 날짜</strong>${plan.estimatedDate}</div>
		<div class="summary-item"><strong>현재 비교 상태</strong>${plan.comparisonStatus}</div>
	`;

	if (plan.comparisonStatus === "앞섬") {
		trajectoryStatus.textContent = `현재 실제 자산이 목표 경로보다 ${formatWon(Math.abs(plan.distanceFromTarget))} 앞서 있습니다.`;
	} else if (plan.comparisonStatus === "뒤처짐") {
		trajectoryStatus.textContent = `현재 실제 자산이 목표 경로보다 ${formatWon(Math.abs(plan.distanceFromTarget))} 뒤처져 있습니다.`;
	} else {
		trajectoryStatus.textContent = "현재 실제 자산이 목표 경로와 거의 동일합니다.";
	}
}

function renderDiagnosis(text) {
	if (!diagnosisContent) return;
	diagnosisContent.innerHTML = `<div class="diagnosis-report">${text.replace(/\n/g, "<br>")}</div>`;
}

function buildDiagnosisPrompt(state) {
	const transactionsPreview = appState.transactions
		.slice(0, 8)
		.map((tx) => `${tx.displayTime} | ${tx.type === "expense" ? "지출" : "수입"} | ${tx.label} | ${formatWon(tx.amount)}`)
		.join("\n");
	const salaryDay = appState.salaryDay;
	const daysUntilSalary = getDaysUntilNextSalaryDay(new Date(), salaryDay);
	const salaryCycleLines = salaryDay
		? `월급 수령일: 매월 ${salaryDay}일\n다음 월급일까지: ${daysUntilSalary}일`
		: "월급 수령일: 미설정";

	return `
역할: 당신은 CFP 자격을 보유한 개인 재무설계사입니다.

분석 기준:
1. 현재 상황
2. 목표 달성 가능성
3. 예상 달성일
4. AI 추천 전략

현재 날짜: ${formatDateISO(state.startDate)}
목표 날짜: ${formatDateISO(state.targetDate)}
현재 자산: ${formatWon(state.latestAssets)}
목표 자산: ${formatWon(appState.targetAssets)}
부족 금액: ${formatWon(state.gapAmount)}
현재 달성률: ${state.achievementRate.toFixed(1)}%
현재 비교 상태: ${state.comparisonStatus}
예상 달성 날짜: ${state.estimatedAchievementDate}
월 필요 저축액: ${formatWon(state.monthlyRequiredSaving)}
주 필요 저축액: ${formatWon(state.weeklyRequiredSaving)}
누적 수입: ${formatWon(state.totalIncome)}
누적 지출: ${formatWon(state.totalExpense)}
${salaryCycleLines}
최근 거래 내역:
${transactionsPreview || "없음"}

한국어로만 작성하고, 아래 형식을 반드시 지켜주세요.

월급 수령일을 반영해 급여 사이클 기준 조언을 포함하세요.
예: "다음 월급일까지 N일 남았습니다.", "월급 수령일까지 지출을 최소화하는 것을 권장합니다.", "다음 급여 유입이 예정되어 있어 목표 달성 가능성이 높아집니다."

1. 현재 상황
2. 목표 달성 가능성
3. 예상 달성일
4. AI 추천 전략
`;
}

function renderTransactionHistory() {
	if (!transactionHistoryList) {
		return;
	}

	if (appState.transactions.length === 0) {
		transactionHistoryList.innerHTML = '<p class="history-empty">아직 등록된 거래가 없습니다.</p>';
		return;
	}

	const sorted = [...appState.transactions].sort((a, b) => b.createdAt - a.createdAt);
	transactionHistoryList.innerHTML = sorted
		.map((tx) => {
			const typeText = tx.type === "expense" ? "지출" : "수입";
			const sign = tx.type === "expense" ? "-" : "+";
			return `
				<div class="history-item">
					<div class="history-datetime">${tx.displayTime}</div>
					<div class="history-type ${tx.type}">${typeText}</div>
					<div class="history-label">${tx.label}</div>
					<div class="history-amount ${tx.type}">${sign}${formatWon(tx.amount)}</div>
				</div>
			`;
		})
		.join("");
}

function setTransactionType(type) {
	appState.currentTransactionType = type;

	if (type === "expense") {
		typeExpenseBtn.classList.add("active");
		typeExpenseBtn.classList.add("expense");
		typeExpenseBtn.setAttribute("aria-selected", "true");

		typeIncomeBtn.classList.remove("active");
		typeIncomeBtn.setAttribute("aria-selected", "false");
	} else {
		typeIncomeBtn.classList.add("active");
		typeIncomeBtn.classList.add("income");
		typeIncomeBtn.setAttribute("aria-selected", "true");

		typeExpenseBtn.classList.remove("active");
		typeExpenseBtn.setAttribute("aria-selected", "false");
	}
}

async function requestGPTConsulting(input, plan) {
	const systemPrompt = `당신은 CFP 자격을 보유한 개인 재무설계사입니다.
반드시 한국어로만 답변하세요.
아래 4개 항목 형식을 반드시 유지하세요.
1. 현재 상황
2. 목표 달성 가능성
3. 예상 달성일
4. AI 추천 전략`;

	const userPrompt = buildDiagnosisPrompt(plan);
	const ruleBasedDraft = buildRuleBasedDiagnosis(plan);

	if (!OPENAI_API_KEY) {
		return ruleBasedDraft;
	}

	try {
		const response = await fetch("https://api.openai.com/v1/chat/completions", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Authorization: `Bearer ${OPENAI_API_KEY}`
			},
			body: JSON.stringify({
				model: OPENAI_MODEL,
				temperature: 0.6,
				messages: [
					{ role: "system", content: systemPrompt },
					{ role: "user", content: `${userPrompt}\n\n참고용 데이터 기반 초안:\n${ruleBasedDraft}` }
				]
			})
		});

		if (!response.ok) {
			throw new Error("요청 실패");
		}

		const data = await response.json();
		const content = data.choices?.[0]?.message?.content?.trim();
		return content || "AI 코칭 결과를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
	} catch (error) {
		return ruleBasedDraft;
	}
}

function showLoadingThenDashboard() {
	step1Screen.classList.add("hidden");
	loadingScreen.classList.remove("hidden");

	setTimeout(() => {
		loadingScreen.classList.add("hidden");
		step2Screen.classList.remove("hidden");
		step2Screen.classList.add("screen-enter");
		requestAnimationFrame(() => {
			step2Screen.classList.remove("screen-enter");
			step2Screen.classList.add("screen-active");
		});
	}, 2300);
}


async function refreshDashboard() {
	calculatePlan();
	renderAnalysis();
	consultingText.textContent = "AI 재무 코칭을 업데이트하고 있습니다.";
	renderDiagnosis("AI 재무 진단을 생성하고 있습니다...");
	const diagnosis = await requestGPTConsulting(appState.input, appState.financialState || appState.plan);
	appState.gptDiagnosis = diagnosis;
	renderDiagnosis(diagnosis);
	consultingText.textContent = "최신 금융 상태를 반영한 진단이 완료되었습니다.";
}

step1Form.addEventListener("submit", async function (event) {
	event.preventDefault();
	formMessage.textContent = "";

	const currentDate = document.getElementById("currentDate").value;
	const targetDate = document.getElementById("targetDate").value;
	const currentAssets = toNumber(document.getElementById("currentAssets").value);
	const monthlyIncome = toNumber(document.getElementById("monthlyIncome").value);
	const salaryDay = toNumber(salaryDaySelect.value);
	const targetAssets = toNumber(document.getElementById("targetAssets").value);

	if (!currentDate || !targetDate || currentAssets === null || monthlyIncome === null || salaryDay === null || targetAssets === null) {
		formMessage.textContent = "모든 입력 항목을 작성해 주세요.";
		return;
	}

	if (currentAssets < 0 || monthlyIncome <= 0 || salaryDay < 1 || salaryDay > 31 || targetAssets <= 0) {
		formMessage.textContent = "금액은 올바른 값으로 입력해 주세요.";
		return;
	}

	if (new Date(targetDate) <= new Date(currentDate)) {
		formMessage.textContent = "목표 날짜는 현재 날짜보다 이후여야 합니다.";
		return;
	}

	appState.input = {
		currentDate,
		targetDate,
		currentAssets,
		monthlyIncome,
		salaryDay,
		targetAssets
	};
	appState.initialAssets = currentAssets;
	appState.monthlyIncome = monthlyIncome;
	appState.salaryDay = salaryDay;
	appState.targetAssets = targetAssets;
	appState.timeline = buildTimeline(new Date(currentDate), new Date(targetDate));
	appState.transactions = [];
	renderTransactionHistory();

	calculatePlan();
	renderAnalysis();
	showLoadingThenDashboard();

	consultingText.textContent = "AI 재무 코칭을 생성하고 있습니다.";
	const gptText = await requestGPTConsulting(appState.input, appState.plan);
	consultingText.textContent = gptText;
	renderDiagnosis(gptText);
});

transactionForm.addEventListener("submit", async function (event) {
	event.preventDefault();

	const label = transactionLabel.value.trim();
	const amount = toNumber(transactionAmount.value);
	if (!label || !amount || amount <= 0) {
		transactionMessage.textContent = "내역과 금액을 올바르게 입력해 주세요.";
		return;
	}

	const now = new Date();
	const txType = appState.currentTransactionType;
	const displayTime = formatDateTimeKorean(now);
	const amountText = formatWon(amount);

	if (txType === "expense") {
		transactionMessage.textContent = `${displayTime} ${label} 지출 ${amountText}이 반영되었습니다.`;
	} else {
		transactionMessage.textContent = `${displayTime} ${label} 수입 ${amountText}이 반영되었습니다.`;
	}

	appState.transactions.push({
		type: txType,
		label,
		amount,
		date: now.toISOString(),
		displayTime,
		createdAt: now.getTime()
	});

	renderTransactionHistory();
	transactionForm.reset();
	await refreshDashboard();
});

typeExpenseBtn.addEventListener("click", function () {
	setTransactionType("expense");
});

typeIncomeBtn.addEventListener("click", function () {
	setTransactionType("income");
});

setTransactionType("expense");
