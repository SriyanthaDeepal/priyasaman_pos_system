import { Prisma } from '../generated/prisma/client.js';

// Used with sales (s) and business documents (d) as the outer query aliases.
export const saleOutstanding = Prisma.sql`greatest(0, coalesce(a.debit,0) - coalesce(p.total,0) - coalesce(r.credit,0))::text`;
export const saleBalanceJoins = Prisma.sql`
  LEFT JOIN LATERAL (
    SELECT sum(l.debit) AS debit
    FROM accounting.journal_lines l JOIN accounting.journal_entrys e ON e.id=l.entry_id AND e.business_id=l.business_id
    JOIN accounting.ledger_accounts a ON a.id=l.account_id AND a.business_id=l.business_id
    WHERE l.business_id=s.business_id AND e.document_id=d.id AND e.status='POSTED' AND l.customer_id=s.customer_id AND a.code='1200'
  ) a ON true
  LEFT JOIN LATERAL (
    SELECT sum(c.amount) AS total
    FROM customer.customer_allocations c JOIN finance.payment_lines l ON l.id=c.payment_line_id AND l.business_id=c.business_id
    WHERE c.business_id=s.business_id AND c.sale_id=s.id AND l.status='COMPLETED'
  ) p ON true
  LEFT JOIN LATERAL (
    SELECT sum(r.total) AS total, sum((
      SELECT sum(l.credit) FROM accounting.journal_lines l
      JOIN accounting.journal_entrys e ON e.id=l.entry_id AND e.business_id=l.business_id
      JOIN accounting.ledger_accounts a ON a.id=l.account_id AND a.business_id=l.business_id
      WHERE l.business_id=r.business_id AND e.document_id=r.document_id AND e.status='POSTED' AND l.customer_id=s.customer_id AND a.code='1200'
    )) AS credit
    FROM returns.sales_returns r JOIN core.business_documents d ON d.id=r.document_id AND d.business_id=r.business_id
    WHERE r.business_id=s.business_id AND r.sale_id=s.id AND d.status='POSTED'
  ) r ON true
`;
