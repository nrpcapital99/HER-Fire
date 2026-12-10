const FIRE_PROJECT = "fire-3849f";
const INVITATION_ORIGIN = "https://fire-3849f.web.app";
const QUEUE = "invitationMail";
const DB_ROOT = "projects/" + FIRE_PROJECT + "/databases/(default)/documents";
const API_ROOT = "https://firestore.googleapis.com/v1/";
const RUN_LIMIT = 20;
const STALE_MS = 15 * 60 * 1000;

// Run from the editor once as the her Capital mailbox owner.
function installInvitationTrigger() {
  queryInvitations(["PENDING", "RETRY"], 1);
  MailApp.getRemainingDailyQuota();
  const existing = ScriptApp.getProjectTriggers().filter(
    (trigger) => trigger.getHandlerFunction() === "processInvitations"
  );
  if (!existing.length) ScriptApp.newTrigger("processInvitations").timeBased().everyMinutes(5).create();
}

function processInvitations() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    for (const invitation of queryInvitations(["PROCESSING"], RUN_LIMIT)) {
      const delivery = invitation.fields.delivery.mapValue.fields;
      if (Date.now() - Date.parse(delivery.startedAt.timestampValue) > STALE_MS) {
        setStatus(invitation, "UNKNOWN", "Check the sender's records before resending.");
      }
    }
    const capacity = Math.min(RUN_LIMIT, MailApp.getRemainingDailyQuota());
    if (!capacity) return;
    const deadline = Date.now() + 4 * 60 * 1000;
    for (const invitation of queryInvitations(["PENDING", "RETRY"], capacity)) {
      if (Date.now() >= deadline || !MailApp.getRemainingDailyQuota()) break;
      processInvitation(invitation);
    }
  } finally {
    lock.releaseLock();
  }
}

function processInvitation(invitation) {
  const token = invitation.name.split("/").pop();
  const fields = invitation.fields;
  const recipient = fields.to.arrayValue.values[0].stringValue;
  const message = fields.message.mapValue.fields;
  const url = INVITATION_ORIGIN + "/#/s/" + token;
  if (!/^[a-f0-9]{64}$/.test(token) || !message.text.stringValue.includes(url)) {
    setStatus(invitation, "ERROR", "The email needs the personal link from " + INVITATION_ORIGIN + ".");
    return;
  }

  const link = request("get", DB_ROOT + "/links/" + token, null, [404])?.fields;
  const batchId = link?.batchId?.stringValue;
  const batch = batchId ? request("get", DB_ROOT + "/batches/" + encodeURIComponent(batchId), null, [404])?.fields : null;
  const expiry = link?.expiresAt?.integerValue ?? link?.expiresAt?.doubleValue;
  if (!link || link.email?.stringValue !== recipient || link.revoked?.booleanValue ||
      (expiry != null && Date.now() >= Number(expiry)) || (batchId && (!batch || batch.revoked.booleanValue))) {
    setStatus(invitation, "CANCELLED", "The personal link is unavailable.");
    return;
  }

  const claimed = setStatus(invitation, "PROCESSING");
  if (!claimed) return;

  try {
    MailApp.sendEmail({
      to: recipient,
      subject: message.subject.stringValue,
      body: message.text.stringValue,
      name: "her Capital",
    });
  } catch (error) {
    setStatus(claimed, "ERROR", error.message);
    return;
  }
  // If this write fails, PROCESSING becomes UNKNOWN. Never send it automatically twice.
  setStatus(claimed, "SUCCESS");
}

function queryInvitations(states, limit) {
  return request("post", DB_ROOT + ":runQuery", {
    structuredQuery: {
      from: [{ collectionId: QUEUE }],
      where: {
        fieldFilter: {
          field: { fieldPath: "delivery.state" },
          op: "IN",
          value: { arrayValue: { values: states.map((state) => ({ stringValue: state })) } },
        },
      },
      limit,
    },
  }).filter((row) => row.document).map((row) => row.document);
}

function setStatus(document, state, error) {
  const delivery = { state: { stringValue: state } };
  if (state === "PROCESSING") delivery.startedAt = { timestampValue: new Date().toISOString() };
  else delivery.updatedAt = { timestampValue: new Date().toISOString() };
  if (error) delivery.error = { stringValue: String(error).slice(0, 300) };
  const path = document.name + "?updateMask.fieldPaths=delivery&currentDocument.updateTime=" +
    encodeURIComponent(document.updateTime);
  return request("patch", path, { fields: { delivery: { mapValue: { fields: delivery } } } }, [409, 412]);
}

function request(method, path, payload, ignored = []) {
  const response = UrlFetchApp.fetch(API_ROOT + path, {
    method,
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
    contentType: "application/json",
    ...(payload == null ? {} : { payload: JSON.stringify(payload) }),
    muteHttpExceptions: true,
  });
  const status = response.getResponseCode();
  if (ignored.includes(status)) return null;
  if (status < 200 || status >= 300) throw new Error("Firestore " + method + " failed (HTTP " + status + ").");
  return JSON.parse(response.getContentText());
}
