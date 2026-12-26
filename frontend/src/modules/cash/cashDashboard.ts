import { retailRequest } from "../../retailApi";

type Option = { id: string; name: string };
export type Entry = {
  id: string; session: string; date: string; type: string; description: string;
  source: string; cents: number; expected?: number; transferId?: string; reference?: string;
  expenseCategoryId?: string; expenseCategoryName?: string;
};

export const drawer = "Cash Register";
export const cents = (value: string | null) => Math.round(Number(value ?? 0) * 100);

type Dashboard = {
  registers: (Option & { accountId: string })[];
  sessions: {
    id: string; registerId: string; openedAt: string; closedAt: string | null; openingAmount: string;
    cashCount_sessionId_list: { id: string; createdAt: string; counted: string; expected: string; countType: string }[];
  }[];
  accounts: (Option & {
    active: boolean; accountType: string;
    bankAccount_accountId_list: {
      id: string; bankName: string; holder: string; lastFour: string;
      bankBranch: string | null; accountType: string | null;
    }[];
  })[];
  categories: Option[];
  owners: (Option & { familyMember_ownerId_list: Option[] })[];
  balances: { accountId: string; _sum: { amountDelta: string | null } }[];
  entries: {
    id: string; sessionId: string | null; accountId: string; createdAt: string; amountDelta: string;
    document: {
      id: string; number: string; documentType: string;
      expense_documentId_list: { description: string; categoryId?: string; category?: { name: string } }[];
      ownerDrawing_documentId_list: { reason: string }[];
    };
  }[];
};

const types: Record<string, string> = {
  SALE: "Sale", SALES_RETURN: "Sales Return", SALE_RETURN: "Sales Return", SALE_CANCEL: "Sale Cancellation",
  EXCHANGE: "Exchange",
  EXPENSE: "Expense", OWNER_DRAWING: "Cash Withdrawal", FUND_TRANSFER: "Fund Transfer",
  CASH_CLOSE: "Cash Adjustment",
};

export async function loadCashDashboard(token: string) {
  const data = await retailRequest<Dashboard>("/cash-registers/dashboard", token);
  const accounts = data.accounts.map(account => ({
    ...account,
    balance: cents(data.balances.find(row => row.accountId === account.id)?._sum.amountDelta ?? null),
  }));
  const sessions = data.sessions.map(row => {
    const closing = row.cashCount_sessionId_list.find(count => count.countType === "CLOSE");
    return {
      id: row.id, registerId: row.registerId, opened: row.openedAt, closed: row.closedAt,
      opening: cents(row.openingAmount), actual: closing ? cents(closing.counted) : undefined,
      expected: closing ? cents(closing.expected) : undefined,
      retained: closing ? cents(closing.counted) : undefined,
    };
  });
  const entries: Entry[] = data.entries.map(row => {
    const { document } = row;
    const type = document.documentType === "PAYMENT"
      ? Number(row.amountDelta) > 0 ? "Customer Payment" : "Supplier Payment"
      : types[document.documentType] ?? document.documentType.replaceAll("_", " ").toLowerCase();
    return {
      id: row.id, session: row.sessionId ?? "", date: row.createdAt, type,
      cents: cents(row.amountDelta), source: row.sessionId ? drawer : row.accountId,
      reference: `${document.documentType}-${document.number.padStart(5, "0")}`,
      description: document.expense_documentId_list[0]?.description ?? document.ownerDrawing_documentId_list[0]?.reason ?? type,
      expenseCategoryId: document.expense_documentId_list[0]?.categoryId,
      expenseCategoryName: document.expense_documentId_list[0]?.category?.name ?? data.categories.find(category => category.id === document.expense_documentId_list[0]?.categoryId)?.name,
      transferId: document.documentType === "FUND_TRANSFER" ? document.id : undefined,
    };
  });
  for (const session of data.sessions) {
    for (const count of session.cashCount_sessionId_list) {
      entries.push({
        id: count.id, session: session.id, date: count.createdAt, type: "Cash Count",
        description: "Cash Count", source: drawer, cents: cents(count.counted), expected: cents(count.expected),
      });
    }
  }
  const banks = accounts.flatMap(account => account.bankAccount_accountId_list.map(bank => ({
    id: account.id, bankId: bank.id, bank: bank.bankName, holder: bank.holder,
    name: account.name, number: bank.lastFour, branch: bank.bankBranch ?? "", kind: bank.accountType ?? "",
    active: account.active, balance: account.balance,
  })));
  return { sessions, entries, banks, accounts, registers: data.registers, categories: data.categories, owners: data.owners };
}
