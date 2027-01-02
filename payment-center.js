/* =========================================================
   ULM WORKHUB
   PAYMENT CENTER - PRODUCTION MANUAL PAYMENT
   ========================================================= */

const ULM_PAYMENT_CONFIG = {
  mode: "manual-production",

  automatic: {
    enabled: false,
    providers: [],
    serverVerificationRequired: true
  }
};


/* =========================================================
   GLOBAL STATE
   ========================================================= */

let pcMethods = [];
let appliedPromo = null;


/* =========================================================
   HELPERS
   ========================================================= */

const $ = (selector) => {
  return document.querySelector(selector);
};


const money = (value) => {
  const amount = Number(value || 0);

  return `৳${amount.toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
};


function esc(value) {
  return String(value ?? "").replace(
    /[&<>'"]/g,
    (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;"
    }[char])
  );
}


/* =========================================================
   AUTH CHECK
   ========================================================= */

async function ensurePaymentCenterUser() {

  if (
    window.ULMMarketplace &&
    typeof ULMMarketplace.requireUser === "function"
  ) {
    try {

      const user =
        await ULMMarketplace.requireUser();

      return user;

    } catch (error) {

      console.error(
        "[Payment Center] Authentication failed:",
        error
      );

      return null;
    }
  }


  if (
    !window.SF_SUPABASE ||
    !SF_SUPABASE.auth
  ) {

    console.error(
      "[Payment Center] Supabase authentication unavailable."
    );

    return null;
  }


  // Read the shared persisted session instead of making a separate Auth
  // network lookup on each page visit. Payment APIs still verify the token.
  const {
    data,
    error
  } = await SF_SUPABASE.auth.getSession();

  const user = data?.session?.user || null;
  if (error && !user) {
    console.error("[Payment Center] Session could not be read:", error);
    return null;
  }

  if (!user) {
    const redirect = encodeURIComponent(location.pathname + location.search + location.hash);
    window.location.replace("/login.html?redirect=" + redirect);
    return null;
  }

  return user;
}


/* =========================================================
   PAYMENT METHOD ERROR
   ========================================================= */

function showPaymentMethodError(message) {

  console.error(
    "[Payment Center] Payment method error:",
    message
  );


  const container =
    $("#pcMethods");


  if (container) {

    container.innerHTML = `
      <div class="pc-card">
        <h3>Payment methods unavailable</h3>

        <p class="pc-muted">
          ${esc(message)}
        </p>
      </div>
    `;
  }


  const paymentSelect =
    $("#pcMethod");


  const directSelect =
    $("#dcMethod");


  if (paymentSelect) {

    paymentSelect.innerHTML = `
      <option value="">
        Payment methods unavailable
      </option>
    `;

    paymentSelect.disabled = true;
  }


  if (directSelect) {

    directSelect.innerHTML = `
      <option value="">
        Payment methods unavailable
      </option>
    `;

    directSelect.disabled = true;
  }


  const submitButton =
    document.querySelector(
      'button[onclick="createManualRequest()"]'
    );


  if (submitButton) {
    submitButton.disabled = true;
  }
}


/* =========================================================
   PAYMENT METHOD OPTIONS
   ========================================================= */

function paymentMethodOptions() {

  if (!Array.isArray(pcMethods) || !pcMethods.length) {

    return `
      <option value="">
        No payment methods available
      </option>
    `;
  }


  return `
    <option value="">
      Choose a payment method
    </option>

    ${pcMethods.map((method) => {

      const key =
        esc(method.method_key);

      const name =
        esc(
          method.display_name ||
          method.destination_label ||
          method.method_key
        );

      return `
        <option value="${key}">
          ${name}
        </option>
      `;

    }).join("")}
  `;
}


/* =========================================================
   LOAD PAYMENT METHODS
   ========================================================= */

async function loadPaymentMethods() {

  console.log(
    "[Payment Center] Loading payment methods..."
  );


  if (!window.SF_SUPABASE) {

    showPaymentMethodError(
      "Secure payment service is unavailable."
    );

    return false;
  }


  try {

    const {
      data,
      error
    } = await SF_SUPABASE.rpc(
      "get_active_payment_methods"
    );


    console.log(
      "[Payment Center] RPC response:",
      {
        data,
        error
      }
    );


    if (error) {

      console.error(
        "[Payment Center] RPC failed:",
        error
      );

      showPaymentMethodError(
        "Payment methods could not be loaded. Please try again."
      );

      return false;
    }


    if (!Array.isArray(data)) {

      console.error(
        "[Payment Center] Invalid RPC response:",
        data
      );

      showPaymentMethodError(
        "Invalid payment method response."
      );

      return false;
    }


    pcMethods = data.filter(
      (method) => {

        return (
          method &&
          method.enabled === true &&
          method.method_key
        );
      }
    );


    console.log(
      "[Payment Center] Active methods:",
      pcMethods
    );


    if (!pcMethods.length) {

      showPaymentMethodError(
        "No payment methods are currently enabled."
      );

      return false;
    }


    renderPaymentMethods();


    return true;

  } catch (error) {

    console.error(
      "[Payment Center] Unexpected payment method error:",
      error
    );

    showPaymentMethodError(
      "Unable to load payment methods."
    );

    return false;
  }
}


/* =========================================================
   RENDER PAYMENT METHODS
   ========================================================= */

function renderPaymentMethods() {

  const container =
    $("#pcMethods");


  const paymentSelect =
    $("#pcMethod");


  const directSelect =
    $("#dcMethod");


  console.log(
    "[Payment Center] Rendering:",
    {
      container,
      paymentSelect,
      directSelect,
      methods: pcMethods
    }
  );


  /* -------------------------------------------------------
     METHOD CARDS
     ------------------------------------------------------- */

  if (container) {

    container.innerHTML =
      pcMethods.map(
        (method, index) => {

          const methodKey =
            esc(method.method_key);


          const displayName =
            esc(
              method.display_name ||
              method.destination_label ||
              method.method_key
            );


          const maskedDestination =
            esc(
              method.masked_destination ||
              "Protected destination"
            );


          const instructions =
            esc(
              method.instructions ||
              "Admin verification is required before payment completion."
            );


          const destination =
            method.destination
              ? String(method.destination)
              : "";


          const safeDestination =
            esc(destination);


          return `
            <div
              class="pc-card pc-method"
              role="button"
              tabindex="0"
              data-method-key="${methodKey}"
            >

              <div class="pc-method-top">

                <span class="pc-badge manual">
                  MANUAL
                </span>

                <span>
                  #${index + 1}
                </span>

              </div>


              <h3>
                ${displayName}
              </h3>


              <div class="pc-masked">
                ${maskedDestination}
              </div>


              ${
                destination
                  ? `
                    <button
                      type="button"
                      class="pc-mini"
                      data-copy-destination="${safeDestination}"
                    >
                      Copy destination
                    </button>
                  `
                  : ""
              }


              <p class="pc-muted">
                ${instructions}
              </p>


              <button
                type="button"
                class="pc-mini"
                data-select-method="${methodKey}"
              >
                Use this method
              </button>

            </div>
          `;
        }
      ).join("");


    /* -------------------------------------------------------
       SELECT METHOD BUTTONS
       ------------------------------------------------------- */

    container
      .querySelectorAll(
        "[data-select-method]"
      )
      .forEach(
        (button) => {

          button.addEventListener(
            "click",
            (event) => {

              event.preventDefault();
              event.stopPropagation();


              const methodKey =
                button.dataset.selectMethod;


              selectPaymentMethod(
                methodKey
              );
            }
          );
        }
      );


    /* -------------------------------------------------------
       CARD CLICK
       ------------------------------------------------------- */

    container
      .querySelectorAll(
        "[data-method-key]"
      )
      .forEach(
        (card) => {

          card.addEventListener(
            "click",
            (event) => {

              if (
                event.target.closest(
                  "button"
                )
              ) {
                return;
              }


              const methodKey =
                card.dataset.methodKey;


              selectPaymentMethod(
                methodKey
              );
            }
          );


          card.addEventListener(
            "keydown",
            (event) => {

              if (
                event.key === "Enter" ||
                event.key === " "
              ) {

                event.preventDefault();


                const methodKey =
                  card.dataset.methodKey;


                selectPaymentMethod(
                  methodKey
                );
              }
            }
          );
        }
      );


    /* -------------------------------------------------------
       COPY DESTINATION
       ------------------------------------------------------- */

    container
      .querySelectorAll(
        "[data-copy-destination]"
      )
      .forEach(
        (button) => {

          button.addEventListener(
            "click",
            async (event) => {

              event.preventDefault();
              event.stopPropagation();


              const value =
                button.dataset.copyDestination;


              await copyPaymentDestination(
                value
              );
            }
          );
        }
      );
  }


  /* -------------------------------------------------------
     PAYMENT SELECT
     ------------------------------------------------------- */

  if (paymentSelect) {

    paymentSelect.innerHTML =
      paymentMethodOptions();

    paymentSelect.disabled =
      false;
  }


  /* -------------------------------------------------------
     DIRECT PAYMENT SELECT
     ------------------------------------------------------- */

  if (directSelect) {

    directSelect.innerHTML =
      paymentMethodOptions();

    directSelect.disabled =
      false;
  }


  console.log(
    "[Payment Center] Payment methods rendered successfully."
  );
}


/* =========================================================
   SELECT PAYMENT METHOD
   ========================================================= */

function selectPaymentMethod(methodKey) {

  if (!methodKey) {
    return;
  }


  const paymentSelect =
    $("#pcMethod");


  if (!paymentSelect) {

    console.error(
      "[Payment Center] #pcMethod not found."
    );

    return;
  }


  const exists =
    pcMethods.some(
      (method) =>
        method.method_key === methodKey
    );


  if (!exists) {

    console.error(
      "[Payment Center] Invalid method:",
      methodKey
    );

    return;
  }


  paymentSelect.value =
    methodKey;


  paymentSelect.dispatchEvent(
    new Event(
      "change",
      {
        bubbles: true
      }
    )
  );


  console.log(
    "[Payment Center] Selected payment method:",
    methodKey
  );


  const checkout =
    document.querySelector(
      ".pc-checkout-card"
    );


  if (checkout) {

    checkout.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
}


/* =========================================================
   COPY PAYMENT DESTINATION
   ========================================================= */

async function copyPaymentDestination(
  value
) {

  if (!value) {
    return;
  }


  try {

    if (
      navigator.clipboard &&
      navigator.clipboard.writeText
    ) {

      await navigator.clipboard.writeText(
        value
      );

    } else {

      const textarea =
        document.createElement("textarea");

      textarea.value =
        value;

      textarea.style.position =
        "fixed";

      textarea.style.opacity =
        "0";

      document.body.appendChild(
        textarea
      );

      textarea.select();

      document.execCommand(
        "copy"
      );

      textarea.remove();
    }


    const result =
      $("#pcResult");


    if (result) {

      result.textContent =
        "Payment destination copied.";
    }


    console.log(
      "[Payment Center] Destination copied."
    );

  } catch (error) {

    console.error(
      "[Payment Center] Copy failed:",
      error
    );


    const result =
      $("#pcResult");


    if (result) {

      result.textContent =
        "Copy was blocked. Please copy it manually.";
    }
  }
}


/* =========================================================
   LOAD LINKED ORDER
   ========================================================= */

async function loadLinkedOrder() {

  const orderInput =
    $("#pcOrderId");


  if (!orderInput) {
    return;
  }


  const orderId =
    orderInput.value.trim();


  if (!orderId) {
    return;
  }


  if (!window.SF_SUPABASE) {
    return;
  }


  try {

    const {
      data,
      error
    } =
      await SF_SUPABASE
        .from("orders")
        .select(
          "id,amount,status"
        )
        .eq(
          "id",
          orderId
        )
        .maybeSingle();


    if (error) {
      throw error;
    }


    if (!data) {

      throw new Error(
        "Linked order not found."
      );
    }


    if (
      ![
        "pending_payment",
        "payment_review"
      ].includes(data.status)
    ) {

      throw new Error(
        "This order is not awaiting payment."
      );
    }


    const amountInput =
      $("#pcAmount");


    if (amountInput) {

      amountInput.value =
        Number(
          data.amount || 0
        ).toFixed(2);
    }


    appliedPromo =
      null;


    if (
      typeof updatePrice ===
      "function"
    ) {

      updatePrice();
    }


    const result =
      $("#pcResult");


    if (result) {

      result.textContent =
        `Linked order loaded. Payable amount: ${money(data.amount)}`;
    }


  } catch (error) {

    console.error(
      "[Payment Center] Order loading failed:",
      error
    );


    const result =
      $("#pcResult");


    if (result) {

      result.textContent =
        error.message ||
        "Could not load linked order.";
    }
  }
}


/* =========================================================
   PROMO / PRICE
   ========================================================= */

async function renderOffers() {

  if (!window.SF_SUPABASE) {
    return;
  }


  const offersContainer =
    $("#pcOffers");


  if (!offersContainer) {
    return;
  }


  try {

    const {
      data,
      error
    } =
      await SF_SUPABASE.rpc(
        "get_active_payment_offers"
      );


    if (
      error ||
      !Array.isArray(data) ||
      !data.length
    ) {

      offersContainer.innerHTML = `
        <div class="pc-card">
          <h3>No active offer right now</h3>

          <p class="pc-muted">
            Check again during checkout.
          </p>
        </div>
      `;

      return;
    }


    offersContainer.innerHTML =
      data.map(
        (offer) => {

          const title =
            esc(offer.title);


          const description =
            esc(
              offer.description ||
              "Limited-time payment offer."
            );


          const code =
            esc(offer.code);


          const discount =
            offer.discount_type ===
            "percent"
              ? `${offer.discount_value}% OFF`
              : `${money(offer.discount_value)} OFF`;


          return `
            <div class="pc-card pc-offer">

              <span class="pc-badge">
                OFFER
              </span>

              <h3>
                ${title}
              </h3>

              <p>
                ${description}
              </p>

              <strong>
                ${discount}
              </strong>

              <div class="pc-code">
                ${code}
              </div>

              <button
                type="button"
                class="pc-mini"
                data-promo-code="${code}"
              >
                Use code
              </button>

            </div>
          `;
        }
      ).join("");


    offersContainer
      .querySelectorAll(
        "[data-promo-code]"
      )
      .forEach(
        (button) => {

          button.addEventListener(
            "click",
            () => {

              const code =
                button.dataset.promoCode;


              const promoInput =
                $("#pcPromo");


              if (promoInput) {

                promoInput.value =
                  code;
              }


              if (
                typeof applyPromo ===
                "function"
              ) {

                applyPromo();
              }
            }
          );
        }
      );

  } catch (error) {

    console.error(
      "[Payment Center] Offers error:",
      error
    );


    offersContainer.innerHTML = `
      <div class="pc-card">
        <h3>Offers unavailable</h3>

        <p class="pc-muted">
          Payment offers could not be loaded.
        </p>
      </div>
    `;
  }
}


/* =========================================================
   PROMO CALCULATION
   ========================================================= */

async function applyPromo() {

  const amount =
    Number(
      $("#pcAmount")?.value || 0
    );


  const code =
    (
      $("#pcPromo")?.value || ""
    )
      .trim()
      .toUpperCase();


  if (
    !amount ||
    !code
  ) {

    const result =
      $("#pcResult");


    if (result) {

      result.textContent =
        "Enter an amount and promo code first.";
    }


    return;
  }


  if (!window.SF_SUPABASE) {
    return;
  }


  try {

    const {
      data,
      error
    } =
      await SF_SUPABASE.rpc(
        "calculate_payment_discount",
        {
          p_amount: amount,
          p_code: code
        }
      );


    if (error) {
      throw error;
    }


    appliedPromo =
      data;


    updatePrice();


    const result =
      $("#pcResult");


    if (result) {

      result.innerHTML =
        `<strong>${esc(
          data.message ||
          "Offer applied."
        )}</strong>`;
    }


  } catch (error) {

    appliedPromo =
      null;


    updatePrice();


    const result =
      $("#pcResult");


    if (result) {

      result.textContent =
        error.message ||
        "Offer could not be applied.";
    }
  }
}


/* =========================================================
   PRICE UPDATE
   ========================================================= */

function updatePrice() {

  const subtotal =
    Number(
      $("#pcAmount")?.value || 0
    );


  const discount =
    appliedPromo
      ? Number(
          appliedPromo.discount_amount || 0
        )
      : 0;


  const total =
    Math.max(
      0,
      subtotal - discount
    );


  if ($("#pcSubtotal")) {

    $("#pcSubtotal").textContent =
      money(subtotal);
  }


  if ($("#pcDiscount")) {

    $("#pcDiscount").textContent =
      `- ${money(discount)}`;
  }


  if ($("#pcTotal")) {

    $("#pcTotal").textContent =
      money(total);
  }
}


/* =========================================================
   AMOUNT LISTENER
   ========================================================= */

document.addEventListener(
  "DOMContentLoaded",
  () => {

    const amount =
      $("#pcAmount");


    if (amount) {

      amount.addEventListener(
        "input",
        () => {

          if (appliedPromo) {

            appliedPromo =
              null;
          }


          updatePrice();
        }
      );
    }
  }
);


/* =========================================================
   PAYMENT PROOF UPLOAD
   ========================================================= */

async function uploadPaymentProof() {

  const file =
    $("#pcProof")?.files?.[0];


  if (!file) {

    return {
      path: null,
      name: null
    };
  }


  if (
    file.size >
    8 * 1024 * 1024
  ) {

    throw new Error(
      "Payment proof must be 8 MB or smaller."
    );
  }


  if (!window.SF_SUPABASE) {

    throw new Error(
      "Secure storage is unavailable."
    );
  }


  const user =
    await ensurePaymentCenterUser();


  if (!user) {

    throw new Error(
      "You must be logged in."
    );
  }


  const safeName =
    file.name
      .replace(
        /[^a-zA-Z0-9._-]/g,
        "_"
      )
      .slice(-160);


  const path =
    `${user.id}/${Date.now()}-${safeName}`;


  const {
    error
  } =
    await SF_SUPABASE
      .storage
      .from("payment-proofs")
      .upload(
        path,
        file,
        {
          upsert: false,
          contentType:
            file.type ||
            "application/octet-stream"
        }
      );


  if (error) {
    throw error;
  }


  return {
    path,
    name: file.name
  };
}


/* =========================================================
   CREATE MANUAL PAYMENT REQUEST
   ========================================================= */

async function createManualRequest() {

  const type =
    $("#pcType")?.value || "";


  const method =
    $("#pcMethod")?.value || "";


  const amount =
    Number(
      $("#pcAmount")?.value || 0
    );


  const reference =
    (
      $("#pcReference")?.value ||
      ""
    ).trim();


  const sender =
    (
      $("#pcSender")?.value ||
      ""
    ).trim();


  const details =
    (
      $("#pcDetails")?.value ||
      ""
    ).trim();


  const promo =
    (
      $("#pcPromo")?.value ||
      ""
    ).trim()
    .toUpperCase();


  const orderId =
    (
      $("#pcOrderId")?.value ||
      ""
    ).trim() ||
    null;


  const result =
    $("#pcResult");


  if (
    amount <= 0 ||
    !method ||
    !reference ||
    !sender ||
    !details
  ) {

    if (result) {

      result.textContent =
        "Please enter amount, payment method, transaction reference, sender account and details.";
    }

    return;
  }


  if (!window.SF_SUPABASE) {

    if (result) {

      result.textContent =
        "Secure payment service is unavailable.";
    }

    return;
  }


  if (result) {

    result.textContent =
      "Creating secure payment request...";
  }


  let proof = {
    path: null,
    name: null
  };


  try {

    proof =
      await uploadPaymentProof();


    const {
      data,
      error
    } =
      await SF_SUPABASE.rpc(
        "create_manual_payment_request",
        {
          p_request_type: type,
          p_method: method,
          p_amount: amount,
          p_reference: reference,
          p_sender_contact: sender,
          p_details: details,
          p_promo_code:
            promo || null,
          p_order_id:
            orderId,
          p_proof_path:
            proof.path,
          p_proof_name:
            proof.name
        }
      );


    if (error) {

      if (proof.path) {

        await SF_SUPABASE
          .storage
          .from("payment-proofs")
          .remove([
            proof.path
          ])
          .catch(() => {});
      }


      throw error;
    }


    if (result) {

      result.innerHTML = `
        <strong>
          Payment request created successfully.
        </strong>
        <br>

        Reference:
        <b>
          ${esc(data?.reference_code || "Created")}
        </b>

        <br>

        Payable:
        <b>
          ${money(data?.final_amount || amount)}
        </b>

        <br>

        Status:
        <b>
          Pending admin verification
        </b>
      `;
    }


  } catch (error) {

    console.error(
      "[Payment Center] Payment request error:",
      error
    );


    if (result) {

      result.textContent =
        error.message ||
        "Could not create payment request.";
    }
  }
}


/* =========================================================
   DIRECT CONTACT PAYMENT
   ========================================================= */

async function submitDirectContact() {

  const name =
    (
      $("#dcName")?.value ||
      ""
    ).trim();


  const phone =
    (
      $("#dcPhone")?.value ||
      ""
    ).trim();


  const method =
    $("#dcMethod")?.value || "";


  const amount =
    Number(
      $("#dcAmount")?.value || 0
    );


  const details =
    (
      $("#dcDetails")?.value ||
      ""
    ).trim();


  const result =
    $("#dcResult");


  if (
    !name ||
    !phone ||
    !method ||
    amount <= 0 ||
    !details
  ) {

    if (result) {

      result.textContent =
        "Please complete your name, contact number, method, amount and contract details.";
    }

    return;
  }


  if (!window.SF_SUPABASE) {

    if (result) {

      result.textContent =
        "Secure payment service is unavailable.";
    }

    return;
  }


  if (result) {

    result.textContent =
      "Sending secure contact request...";
  }


  try {

    const {
      data,
      error
    } =
      await SF_SUPABASE.rpc(
        "create_direct_contact_payment_request",
        {
          p_name: name,
          p_phone: phone,
          p_method: method,
          p_amount: amount,
          p_details: details
        }
      );


    if (error) {
      throw error;
    }


    if (result) {

      result.innerHTML = `
        <strong>
          Contact request sent successfully.
        </strong>
        <br>

        Reference:
        <b>
          ${esc(
            data?.reference_code ||
            "Submitted"
          )}
        </b>
      `;
    }


  } catch (error) {

    console.error(
      "[Payment Center] Direct contact error:",
      error
    );


    if (result) {

      result.textContent =
        error.message ||
        "Could not submit direct request.";
    }
  }
}


/* =========================================================
   INITIALIZE PAYMENT CENTER
   ========================================================= */

async function loadPaymentCenter() {

  console.log(
    "======================================"
  );

  console.log(
    "[Payment Center] Initializing..."
  );

  console.log(
    "======================================"
  );


  const user =
    await ensurePaymentCenterUser();


  if (!user) {

    console.warn(
      "[Payment Center] No authenticated user."
    );

    return;
  }


  console.log(
    "[Payment Center] Authenticated user:",
    user.id
  );


  const methodsLoaded =
    await loadPaymentMethods();


  if (!methodsLoaded) {
    return;
  }


  if (
    typeof renderOffers ===
    "function"
  ) {

    await renderOffers();
  }


  updatePrice();


  const urlParams =
    new URLSearchParams(
      window.location.search
    );


  const orderId =
    urlParams.get("order_id") ||
    urlParams.get("order");


  if (
    orderId &&
    $("#pcOrderId")
  ) {

    $("#pcOrderId").value =
      orderId;


    await loadLinkedOrder();
  }


  console.log(
    "[Payment Center] Ready."
  );
}


/* =========================================================
   DOM READY
   ========================================================= */

document.addEventListener(
  "DOMContentLoaded",
  () => {

    console.log(
      "[Payment Center] DOM ready."
    );


    const orderInput =
      $("#pcOrderId");


    if (orderInput) {

      orderInput.addEventListener(
        "change",
        loadLinkedOrder
      );
    }


    loadPaymentCenter();
  }
);