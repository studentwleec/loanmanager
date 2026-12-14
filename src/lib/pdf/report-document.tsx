import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import { formatMoney, toCents } from "@/lib/finance/money";
import type { ReportsData } from "@/lib/data/reports";
import type { BusinessSettings } from "@/lib/types";
import { formatPeriod } from "@/lib/utils";

const styles = StyleSheet.create({
  page: { padding: 34, fontSize: 8, fontFamily: "Helvetica", color: "#0f1b2d" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    borderBottomWidth: 2,
    borderBottomColor: "#2559eb",
    paddingBottom: 10,
  },
  business: { fontSize: 15, fontFamily: "Helvetica-Bold", color: "#0a1b33" },
  muted: { color: "#64748b", fontSize: 7.5, marginTop: 2 },
  badge: {
    backgroundColor: "#eff5ff",
    color: "#1d47d8",
    borderRadius: 4,
    paddingVertical: 3,
    paddingHorizontal: 7,
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
  },
  title: { fontSize: 16, fontFamily: "Helvetica-Bold", marginTop: 16, color: "#0a1b33" },
  sectionTitle: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    marginTop: 16,
    marginBottom: 5,
    color: "#0a1b33",
  },
  cards: { flexDirection: "row", gap: 8, marginTop: 10 },
  card: { flex: 1, borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 5, padding: 8 },
  cardLabel: { fontSize: 6.5, letterSpacing: 0.6, color: "#64748b", textTransform: "uppercase" },
  cardValue: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 3, color: "#0a1b33" },
  table: { borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 4, overflow: "hidden" },
  th: {
    flexDirection: "row",
    backgroundColor: "#f4f6fb",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    paddingVertical: 4,
    paddingHorizontal: 5,
  },
  tr: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
    paddingVertical: 3.5,
    paddingHorizontal: 5,
  },
  trLast: { flexDirection: "row", paddingVertical: 3.5, paddingHorizontal: 5 },
  thText: { fontSize: 6.5, fontFamily: "Helvetica-Bold", color: "#475569", textTransform: "uppercase" },
  cell: { fontSize: 7.5, color: "#334155" },
  right: { textAlign: "right" },
  strong: { fontFamily: "Helvetica-Bold", color: "#0a1b33" },
  footer: {
    position: "absolute",
    bottom: 22,
    left: 34,
    right: 34,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingTop: 6,
    fontSize: 7,
    color: "#94a3b8",
    textAlign: "center",
  },
});

const widths = {
  period: 1.2,
  payments: 0.8,
  total: 1.1,
  capital: 1.1,
  profit: 1.1,
};

export function ReportDocument({
  settings,
  data,
  generatedBy,
}: {
  settings: BusinessSettings;
  data: ReportsData;
  generatedBy: string;
}) {
  const fmt = (value: number | string) =>
    formatMoney(toCents(Number(value)), {
      symbol: settings.currency_symbol,
      locale: settings.locale,
    });

  const groupLabel =
    data.group === "week" ? "Semanal" : data.group === "month" ? "Mensual" : "Diario";

  return (
    <Document title="Reporte financiero" author={settings.business_name}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.business}>{settings.business_name}</Text>
            {settings.business_phone ? <Text style={styles.muted}>{settings.business_phone}</Text> : null}
            {settings.business_address ? <Text style={styles.muted}>{settings.business_address}</Text> : null}
          </View>
          <Text style={styles.badge}>REPORTE FINANCIERO</Text>
        </View>

        <Text style={styles.title}>Reporte del período</Text>
        <Text style={styles.muted}>
          Del {data.from} al {data.to} · Agrupación de cobros: {groupLabel} · Generado por {generatedBy}
        </Text>

        <View style={styles.cards}>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Cobrado</Text>
            <Text style={styles.cardValue}>{fmt(data.totals.collected)}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Capital recuperado</Text>
            <Text style={styles.cardValue}>{fmt(data.totals.capital)}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Ganancia</Text>
            <Text style={styles.cardValue}>{fmt(data.totals.profit)}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Gastos</Text>
            <Text style={styles.cardValue}>{fmt(data.totals.expenses)}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Estado de resultados</Text>
        <View style={styles.table}>
          <TableRow header cells={[["Concepto", 2.4], ["Monto", 1]]} />
          <TableRow cells={[["Cobros recibidos", 2.4], [fmt(data.pnl.payments_collected), 1]]} />
          <TableRow cells={[["Capital recuperado", 2.4], [fmt(data.pnl.capital_recovered), 1]]} />
          <TableRow cells={[["Ganancia reconocida", 2.4], [fmt(data.pnl.profit_earned), 1]]} />
          <TableRow cells={[["Ingreso por contrato", 2.4], [fmt(data.pnl.contract_income), 1]]} />
          <TableRow cells={[["Otros ingresos", 2.4], [fmt(data.pnl.other_income), 1]]} />
          <TableRow cells={[["Gastos", 2.4], [`- ${fmt(data.pnl.expenses)}`, 1]]} />
          <TableRow
            cells={[["Resultado neto", 2.4], [fmt(data.pnl.net_income), 1]]}
            strong
            last
          />
        </View>

        <Text style={styles.sectionTitle}>Cartera</Text>
        <View style={styles.table}>
          <TableRow header cells={[["Préstamos activos", 1.2], ["Pagados", 1], ["Renovados", 1], ["Capital activo", 1.2], ["Por cobrar", 1.2]]} />
          <TableRow
            last
            cells={[
              [String(data.loans.active), 1.2],
              [String(data.loans.paid), 1],
              [String(data.loans.settled), 1],
              [fmt(data.loans.capitalActive), 1.2],
              [fmt(data.loans.pendingBalance), 1.2],
            ]}
          />
        </View>

        <Text style={styles.sectionTitle}>Cobros por período ({groupLabel.toLowerCase()})</Text>
        <View style={styles.table}>
          <TableRow
            header
            cells={[
              ["Período", widths.period],
              ["Pagos", widths.payments],
              ["Total", widths.total],
              ["Capital", widths.capital],
              ["Ganancia", widths.profit],
            ]}
          />
          {data.payments.length === 0 ? (
            <TableRow last cells={[["Sin cobros en el período", 5.2]]} />
          ) : (
            data.payments.map((row, index) => (
              <TableRow
                key={row.period}
                last={index === data.payments.length - 1}
                cells={[
                  [formatPeriod(row.period, data.group, settings.locale), widths.period],
                  [String(row.payments_count), widths.payments],
                  [fmt(row.total), widths.total],
                  [fmt(row.capital), widths.capital],
                  [fmt(row.profit), widths.profit],
                ]}
              />
            ))
          )}
        </View>

        <Text style={styles.sectionTitle}>Desempeño por cobrador</Text>
        <View style={styles.table}>
          <TableRow
            header
            cells={[
              ["Cobrador", 1.6],
              ["Cobros", 0.7],
              ["Cobrado", 1],
              ["Ganancia", 1],
              ["Activos", 0.7],
              ["Pendiente", 1],
            ]}
          />
          {data.collectors.length === 0 ? (
            <TableRow last cells={[["Sin actividad", 6]]} />
          ) : (
            data.collectors.map((row, index) => (
              <TableRow
                key={row.collector_id}
                last={index === data.collectors.length - 1}
                cells={[
                  [row.collector_name, 1.6],
                  [String(row.payments_count), 0.7],
                  [fmt(row.collected), 1],
                  [fmt(row.profit), 1],
                  [String(row.active_loans), 0.7],
                  [fmt(row.pending_balance), 1],
                ]}
              />
            ))
          )}
        </View>

        <Text style={styles.sectionTitle}>Gastos del período</Text>
        <View style={styles.table}>
          <TableRow
            header
            cells={[
              ["Fecha", 0.9],
              ["Categoría", 1],
              ["Descripción", 2.4],
              ["Monto", 1],
              ["Estado", 0.8],
            ]}
          />
          {data.expenses.length === 0 ? (
            <TableRow last cells={[["Sin gastos registrados", 6.1]]} />
          ) : (
            data.expenses.map((expense, index) => (
              <TableRow
                key={expense.id}
                last={index === data.expenses.length - 1}
                cells={[
                  [expense.expense_date, 0.9],
                  [expense.category, 1],
                  [expense.description, 2.4],
                  [fmt(expense.amount), 1],
                  [expense.is_voided ? "Anulado" : "Válido", 0.8],
                ]}
              />
            ))
          )}
        </View>

        <Text style={styles.footer}>
          {settings.business_name} · Reporte generado por LoanManager Pro · {settings.currency_code}
        </Text>
      </Page>
    </Document>
  );
}

function TableRow({
  cells,
  header,
  strong,
  last,
}: {
  cells: [string, number][];
  header?: boolean;
  strong?: boolean;
  last?: boolean;
}) {
  return (
    <View style={header ? styles.th : last ? styles.trLast : styles.tr}>
      {cells.map(([text, grow], index) => (
        <Text
          key={`${text}-${index}`}
          style={[
            header ? styles.thText : styles.cell,
            index > 0 ? styles.right : {},
            strong && !header ? styles.strong : {},
            { flexGrow: grow, flexBasis: 0 },
          ]}
        >
          {text}
        </Text>
      ))}
    </View>
  );
}
