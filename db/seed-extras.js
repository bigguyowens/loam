// FAQ, blog, promotions, and the admin account.
async function run(pool, ADMIN_EMAIL, ADMIN_PASS, bcrypt) {

  // ---- FAQ -----------------------------------------------------------------
  const faq = [
    ["Orders & Shipping", [
      ["When will my plants ship?", "Orders placed before noon ship the same business day. We hold shipments when temperatures at your destination are forecast below freezing or above 95F, and email you when that happens."],
      ["How are live plants packed?", "Roots are wrapped damp, the pot is braced so it cannot shift, and the foliage is sleeved. Most plants travel fine for three days in the box."],
      ["Do you ship everywhere?", "We ship to the lower 48. Some live plants cannot cross state lines into California, Arizona, Oregon, Washington, or Hawaii because of agricultural rules."],
    ]],
    ["Plant Care", [
      ["My plant arrived droopy. Is it dying?", "Almost certainly not. Transit shock is normal. Unbox it, water it, put it somewhere bright but out of direct sun, and leave it alone for a week."],
      ["How often should I water?", "Less than you think. Push a finger two inches into the soil. If it comes out damp, wait. Most houseplants die from kindness, not neglect."],
      ["Why are the leaves yellowing?", "Usually overwatering, occasionally not enough light. If the lower leaves yellow and feel soft, cut back on water. If growth is pale and stretched, move it closer to a window."],
    ]],
    ["Returns", [
      ["What is your guarantee?", "Thirty days on live plants. If something arrives damaged or fails to establish, send a photo and we will replace it or refund you."],
      ["Can I return a pot or tool?", "Yes, within 30 days, unused and in its packaging. Soil and opened seed packets cannot be returned."],
    ]],
  ];
  for (let i = 0; i < faq.length; i++) {
    const r = await pool.query(
      `INSERT INTO faq_categories (name, slug, sort_order) VALUES ($1,$2,$3) RETURNING id`,
      [faq[i][0], faq[i][0].toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), i]
    ).catch(async () => pool.query(
      `INSERT INTO faq_categories (name, slug) VALUES ($1,$2) RETURNING id`,
      [faq[i][0], faq[i][0].toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")]
    ));
    const catId = r.rows[0].id;
    for (let j = 0; j < faq[i][1].length; j++) {
      const [q, a] = faq[i][1][j];
      await pool.query(
        `INSERT INTO faq_items (category_id, question, answer, sort_order) VALUES ($1,$2,$3,$4)`,
        [catId, q, a, j]
      ).catch(() => pool.query(
        `INSERT INTO faq_items (category_id, question, answer) VALUES ($1,$2,$3)`, [catId, q, a]
      ));
    }
  }
  console.log("  faq");

  // ---- promotions ----------------------------------------------------------
  for (const [code, pct, desc] of [
    ["WELCOME10", 10, "10% off your first order"],
    ["SPRING15",  15, "Spring planting season"],
  ]) {
    await pool.query(
      `INSERT INTO promotions (code, discount_percent, description, active)
       VALUES ($1,$2,$3,true) ON CONFLICT DO NOTHING`, [code, pct, desc]
    ).catch(() => {});
  }
  console.log("  promotions");

  // ---- admin account -------------------------------------------------------
  const hash = await bcrypt.hash(ADMIN_PASS, 12);
  await pool.query(
    `INSERT INTO users (first_name, last_name, email, password, role, privacy_consent)
     VALUES ('Loam','Admin',$1,$2,'admin',true)
     ON CONFLICT (email) DO UPDATE SET password=$2, role='admin'`,
    [ADMIN_EMAIL, hash]
  );
  console.log("  admin account: " + ADMIN_EMAIL + " / " + ADMIN_PASS);
}

module.exports = { run };
