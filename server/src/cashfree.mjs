import crypto from 'node:crypto';

/**
 * Verifies Cashfree PG v4 webhook signature using HMAC-SHA256(timestamp + rawBody).
 */
export function verifyCashfreeWebhookSignature({
  rawBody,
  timestamp,
  signature,
  secret,
}) {
  if (!secret) return false;
  if (!timestamp || !signature || !rawBody) return false;

  const payload = `${timestamp}${rawBody}`;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(String(signature), 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Creates a Cashfree PG order (UPI / Google Pay / Paytm / Cards).
 * Calls the real Cashfree API when merchant credentials are configured;
 * otherwise returns a local sandbox checkout session for testing.
 */
export async function createCashfreeOrder({
  orderId,
  amountInr,
  user,
  paymentMethod = 'UPI',
  config,
}) {
  const { clientId, clientSecret, apiVersion, pgBaseUrl, env } = config.cashfree;

  if (clientId && clientSecret) {
    const response = await fetch(`${pgBaseUrl}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': apiVersion,
        'x-client-id': clientId,
        'x-client-secret': clientSecret,
      },
      body: JSON.stringify({
        order_id: orderId,
        order_amount: Number(amountInr.toFixed(2)),
        order_currency: 'INR',
        customer_details: {
          customer_id: user.uid,
          customer_name: user.name,
          customer_email: user.email,
          customer_phone: user.phone.replace(/^\+91/, '') || '9999999999',
        },
        order_meta: {
          return_url: `${config.publicBaseUrl}/api/wallet/return?order_id={order_id}`,
          notify_url: `${config.publicBaseUrl}/api/wallet/webhook/cashfree`,
          payment_methods: mapPaymentMethodFilter(paymentMethod),
        },
        order_note: 'AuraParty Coin Recharge',
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      const err = new Error(data.message || 'Cashfree order creation failed');
      err.statusCode = 502;
      throw err;
    }

    return {
      mode: env,
      cfOrderId: String(data.cf_order_id || orderId),
      paymentSessionId: data.payment_session_id,
      checkoutUrl: `${config.publicBaseUrl}/api/wallet/checkout-page?session_id=${encodeURIComponent(
        data.payment_session_id
      )}&env=${encodeURIComponent(env)}`,
    };
  }

  // Local Sandbox mode when Merchant API Keys are not yet populated in .env
  const sandboxSessionId = `session_sandbox_${crypto.randomUUID()}`;
  return {
    mode: 'sandbox_local',
    cfOrderId: `cf_sandbox_${orderId}`,
    paymentSessionId: sandboxSessionId,
    checkoutUrl: `${config.publicBaseUrl}/api/wallet/sandbox-checkout?order_id=${encodeURIComponent(
      orderId
    )}`,
  };
}

/**
 * Initiates a verified creator payout via Cashfree Payouts V2 API (or local sandbox).
 */
export async function initiateCashfreePayout({
  transferId,
  amountInr,
  upiId,
  user,
  config,
}) {
  const { payoutClientId, payoutClientSecret, payoutBaseUrl, env } = config.cashfree;

  if (payoutClientId && payoutClientSecret) {
    const response = await fetch(`${payoutBaseUrl}/transfers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': '2024-01-01',
        'x-client-id': payoutClientId,
        'x-client-secret': payoutClientSecret,
      },
      body: JSON.stringify({
        transfer_id: transferId,
        transfer_amount: Number(amountInr.toFixed(2)),
        transfer_mode: 'upi',
        beneficiary_details: {
          beneficiary_id: `ben_${user.uid}`,
          beneficiary_name: user.name,
          beneficiary_instrument_details: {
            vpa: upiId,
          },
          beneficiary_contact_details: {
            email: user.email,
            phone: user.phone.replace(/^\+91/, '') || '9999999999',
          },
        },
        transfer_remarks: 'AuraParty Creator Diamond Withdrawal',
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      const err = new Error(data.message || 'Cashfree payout failed');
      err.statusCode = 502;
      throw err;
    }

    return {
      mode: env,
      cfTransferId: String(data.cf_transfer_id || transferId),
      status: data.status === 'SUCCESS' ? 'SUCCESS' : 'PROCESSING',
    };
  }

  return {
    mode: 'sandbox_local',
    cfTransferId: `cf_tr_sandbox_${transferId}`,
    status: 'PROCESSING',
  };
}

function mapPaymentMethodFilter(method) {
  switch (String(method).toUpperCase()) {
    case 'GPAY':
    case 'PAYTM':
    case 'UPI':
      return 'upi';
    case 'CARD':
      return 'cc,dc';
    default:
      return 'upi,cc,dc,nb';
  }
}
