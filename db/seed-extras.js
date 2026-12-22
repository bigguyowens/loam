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

  // ---- blog ----------------------------------------------------------------
  const blogCats = [
    ["Growing Guides", "growing-guides", "#2f4733"],
    ["Seasonal",       "seasonal",       "#8a4b2a"],
    ["From the Nursery","from-the-nursery","#4a3a28"],
  ];
  const catIds = {};
  for (const [name, slug, color] of blogCats) {
    const r = await pool.query(
      `INSERT INTO blog_categories (name, slug, color) VALUES ($1,$2,$3) RETURNING id`,
      [name, slug, color]
    );
    catIds[slug] = r.rows[0].id;
  }

  const posts = [
    ["Why your fiddle leaf fig keeps dropping leaves", "fiddle-leaf-fig-dropping-leaves", "growing-guides",
     "Nine times out of ten it is not a mystery disease. It is a draft, a move, or a watering schedule the plant cannot predict.",
     "Fiddle leaf figs have a reputation for being dramatic, and they have earned it. But the drama is usually a response to one of three things, and none of them require a plant pathologist.\n\n**Drafts.** A fig sitting near a door, a vent, or a leaky window gets a cold shock every time the air moves. The plant responds by shedding the leaves closest to the source. Move it four feet and watch what happens.\n\n**Relocation.** Figs acclimate slowly and resent being moved. Expect leaf drop for two to three weeks after any change in position. This is not a problem to solve, it is a cost to accept. Choose the spot once.\n\n**Inconsistent watering.** Not too much or too little, but unpredictable. A fig watered deeply every ten days will outperform one watered a splash at a time whenever someone remembers."],
    ["What peat-free actually means", "what-peat-free-means", "growing-guides",
     "Peat bogs store more carbon per acre than rainforest and take thousands of years to form. Here is what we use instead.",
     "Every potting mix we sell is peat free, and we get asked why often enough that it is worth writing down.\n\nPeat is excellent growing medium. It holds water, it is sterile, it is consistent. It is also harvested from bogs that took between two and ten thousand years to form, and that store enormous amounts of carbon while they are intact.\n\nWe build our mixes on coco coir instead, with bark fines for structure and perlite for drainage. Coir is a coconut processing byproduct, it behaves similarly to peat once buffered, and it is genuinely renewable.\n\nThe honest caveat: coir holds nutrients differently than peat and can run short on calcium and magnesium. Our mixes are amended for it. If you are blending your own, account for it."],
    ["Fall is the right time to plant, not spring", "fall-planting", "seasonal",
     "Spring feels like planting season. For perennials, shrubs, and trees, autumn is usually the better bet.",
     "Garden centres are busiest in May, which is a shame, because for most woody plants and perennials autumn is the better planting window.\n\nThe soil is still warm from summer, so roots keep growing even as the top of the plant goes dormant. Rain is more reliable. And the plant has months to establish before it is asked to do anything demanding.\n\nA shrub planted in October spends the winter putting down roots. The same shrub planted in April has six weeks before summer heat arrives, and spends its first year just trying to keep up.\n\nThe exception is anything marginally hardy in your zone. Those go in spring, so they have a full season before their first winter."],
    ["How we pack a plant", "how-we-pack-a-plant", "from-the-nursery",
     "A plant in a box is a plant in the dark, upside down, for three days. Here is what we do about it.",
     "Shipping a living thing through a parcel network is a strange problem. The box will be dropped, inverted, and left on a truck. The plant has to come out the other end intact.\n\nThe soil surface gets a layer of sphagnum, then a paper collar taped to the pot rim. This keeps the root ball in the pot when the box turns over, which it will.\n\nThe pot sits in a cradle cut from corrugate, braced against the box walls so nothing slides. Foliage gets a paper sleeve, loose enough not to crush, tight enough not to whip around.\n\nWe do not use plastic padding. It traps humidity against the leaves and three days of that causes more damage than the knocks would have."],
  ];
  for (const [title, slug, catSlug, excerpt, body] of posts) {
    await pool.query(
      `INSERT INTO blog_posts (title, slug, excerpt, body, category_id, author_name, published, published_at, created_at)
       VALUES ($1,$2,$3,$4,$5,'Loam',true,NOW(),NOW())`,
      [title, slug, excerpt, body, catIds[catSlug]]
    );
  }
  console.log("  blog (" + blogCats.length + " categories, " + posts.length + " posts)");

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
  // Only echo the password when it is the published default, which is no
  // secret anyway. A value supplied via SEED_ADMIN_PASSWORD is a real
  // credential and must not end up in a terminal scrollback or a CI log.
  if (process.env.SEED_ADMIN_PASSWORD) {
    console.log("  admin account: " + ADMIN_EMAIL + " (password as supplied in SEED_ADMIN_PASSWORD)");
  } else {
    console.log("  admin account: " + ADMIN_EMAIL + " / " + ADMIN_PASS + "  <- change this before going public");
  }
}

module.exports = { run };
