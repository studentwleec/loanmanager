import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatMoney, toCents } from "@/lib/finance/money";
import type { BusinessSettings, PaymentView } from "@/lib/types";

const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 9,
    fontFamily: "Helvetica",
    color: "#0f1b2d",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderBottomWidth: 2,
    borderBottomColor: "#2559eb",
    paddingBottom: 14,
  },
  businessName: { fontSize: 16, fontFamily: "Helvetica-Bold", color: "#0a1b33" },
  muted: { color: "#64748b", fontSize: 8, marginTop: 2 },
  badge: {
    backgroundColor: "#eff5ff",
    color: "#1d47d8",
    borderRadius: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
  },
  title: {
    fontSize: 18,
    fontFamily: "Helvetica-Bold",
    color: "#0a1b33",
    marginTop: 22,
  },
  code: { fontSize: 10, fontFamily: "Helvetica-Bold", color: "#2559eb", marginTop: 2 },
  grid: { flexDirection: "row", gap: 14, marginTop: 18 },
  box: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 6,
    padding: 10,
  },
  boxTitle: {
    fontSize: 7,
    letterSpacing: 1,
    color: "#64748b",
    textTransform: "uppercase",
    marginBottom: 4,
  },
  value: { fontSize: 10, fontFamily: "Helvetica-Bold", color: "#0a1b33" },
  amountBox: {
    marginTop: 18,
    backgroundColor: "#f4f6fb",
    borderRadius: 6,
    padding: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  amountLabel: { fontSize: 8, color: "#64748b", textTransform: "uppercase", letterSpacing: 1 },
  amount: { fontSize: 22, fontFamily: "Helvetica-Bold", color: "#0a1b33" },
  table: { marginTop: 16, borderTopWidth: 1, borderTopColor: "#e2e8f0" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  label: { color: "#64748b" },
  strong: { fontFamily: "Helvetica-Bold", color: "#0a1b33" },
  footer: {
    position: "absolute",
    bottom: 32,
    left: 40,
    right: 40,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingTop: 10,
    fontSize: 8,
    color: "#64748b",
    textAlign: "center",
  },
  void: {
    marginTop: 14,
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fecaca",
    color: "#b91c1c",
    borderRadius: 6,
    padding: 8,
    fontSize: 9,
    fontFamily: "Helvetica-Bold",
    textAlign: "center",
  },
  logo: { width: 54, height: 54, objectFit: "contain", marginBottom: 6 },
});

export function ReceiptDocument({
  settings,
  payment,
}: {
  settings: BusinessSettings;
  payment: PaymentView;
}) {
  const fmt = (value: number | string) =>
    formatMoney(toCents(Number(value)), {
      symbol: settings.currency_symbol,
      locale: settings.locale,
    });

  const canUseLogo =
    settings.logo_url &&
    !settings.logo_url.toLowerCase().endsWith(".svg") &&
    /^https?:\/\//.test(settings.logo_url);

  return (
    <Document
      title={`Recibo ${payment.payment_code}`}
      author={settings.business_name}
      subject="Recibo de pago"
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF sin HTML: la imagen no acepta alt */}
            {canUseLogo ? <Image src={settings.logo_url!} style={styles.logo} /> : null}
            <Text style={styles.businessName}>{settings.business_name}</Text>
            {settings.legal_name ? <Text style={styles.muted}>{settings.legal_name}</Text> : null}
            {settings.business_phone ? <Text style={styles.muted}>{settings.business_phone}</Text> : null}
            {settings.business_address ? <Text style={styles.muted}>{settings.business_address}</Text> : null}
          </View>
          <Text style={styles.badge}>RECIBO DE PAGO</Text>
        </View>

        <Text style={styles.title}>Comprobante de pago</Text>
        <Text style={styles.code}>{payment.payment_code}</Text>
        {payment.status === "voided" ? (
          <Text style={styles.void}>PAGO ANULADO · {payment.void_reason ?? ""}</Text>
        ) : null}

        <View style={styles.grid}>
          <View style={styles.box}>
            <Text style={styles.boxTitle}>Cliente</Text>
            <Text style={styles.value}>{payment.client_name}</Text>
            <Text style={styles.muted}>{payment.client_code} · {payment.client_phone}</Text>
          </View>
          <View style={styles.box}>
            <Text style={styles.boxTitle}>Préstamo</Text>
            <Text style={styles.value}>{payment.loan_number}</Text>
            <Text style={styles.muted}>
              Cuota #{payment.installment_number} · vence {payment.due_date}
            </Text>
          </View>
        </View>

        <View style={styles.amountBox}>
          <View>
            <Text style={styles.amountLabel}>Monto recibido</Text>
            <Text style={styles.amount}>{fmt(payment.amount)}</Text>
          </View>
          <View>
            <Text style={styles.amountLabel}>Balance pendiente</Text>
            <Text style={styles.value}>{fmt(payment.balance_after)}</Text>
          </View>
        </View>

        <View style={styles.table}>
          <Row label="Fecha del pago" value={new Date(payment.paid_at).toLocaleString(settings.locale)} />
          <Row label="Método de pago" value={PAYMENT_METHOD_LABEL[payment.method] ?? payment.method} />
          <Row label="Cobrador" value={payment.collector_name ?? "—"} />
          <Row label="Capital recuperado" value={fmt(payment.principal_portion)} />
          <Row label="Ganancia reconocida" value={fmt(payment.profit_portion)} />
          {payment.notes ? <Row label="Notas" value={payment.notes} /> : null}
        </View>

        <Text style={styles.footer}>
          {settings.receipt_footer}
          {"\n"}
          {settings.business_name} · {settings.business_phone ?? ""} · Documento generado por LoanManager Pro
        </Text>
      </Page>
    </Document>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.strong}>{value}</Text>
    </View>
  );
}
