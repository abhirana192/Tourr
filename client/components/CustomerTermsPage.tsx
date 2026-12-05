import { CUSTOMER_ACCEPTANCE_NOTICE, CUSTOMER_ACCEPTANCE_POINTS, CUSTOMER_ACKNOWLEDGEMENT, CUSTOMER_TERMS_SECTIONS, THIRD_PARTY_TERMS_ACCEPTANCE, THIRD_PARTY_TERMS_SECTIONS, WINTER_GEAR_TERMS_SECTIONS } from "../../shared/customerTerms";

export function CustomerTermsPage() {
  return <section className="invoice-terms-page" aria-label="Terms and customer acknowledgement">
    <header className="invoice-terms-page-header">
      <strong>JIGUANG TOUR</strong>
      <span>4708 NWT Ltd. c/o JiGuang Tour</span>
    </header>
    <h2>TERMS &amp; CONDITIONS AND CUSTOMER ACKNOWLEDGEMENT</h2>
    <div className="invoice-terms-columns">
      {CUSTOMER_TERMS_SECTIONS.map((section) => <section key={section.heading} className="invoice-terms-section">
        <h4>{section.heading}</h4>
        {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        {section.bullets && <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
        {section.closing?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </section>)}
    </div>
    <h3 className="invoice-terms-ack-title">{CUSTOMER_ACKNOWLEDGEMENT}</h3>
    <p className="invoice-terms-acceptance-notice">{CUSTOMER_ACCEPTANCE_NOTICE}</p>
    <ul className="invoice-terms-acceptance-points">
      {CUSTOMER_ACCEPTANCE_POINTS.map((point) => <li key={point}>{point}</li>)}
    </ul>
    <footer className="invoice-terms-page-footer">
      <strong>JIGUANG TOUR</strong>
      <span>159 Curry Drive, Yellowknife, NT, Canada X1A 0G4</span>
      <span>www.jiguang.ca</span>
    </footer>
  </section>;
}

export function ThirdPartyTermsPage() {
  const renderSections = (sections: typeof THIRD_PARTY_TERMS_SECTIONS) => sections.map((section) => <section key={section.heading} className="invoice-terms-section">
    <h4>{section.heading}</h4>
    {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
  </section>);

  return <section className="invoice-terms-page invoice-third-party-terms-page" aria-label="Third-party tour terms and acknowledgement">
    <header className="invoice-terms-page-header">
      <strong>JIGUANG TOUR</strong>
      <span>4708 NWT Ltd. c/o JiGuang Tour</span>
    </header>
    <h2>THIRD-PARTY TOUR &amp; ACTIVITIES</h2>
    <h3>TERMS &amp; CONDITIONS AND CUSTOMER ACKNOWLEDGEMENT</h3>
    <div className="invoice-third-party-terms-columns">
      <div className="invoice-third-party-terms-column">{renderSections(THIRD_PARTY_TERMS_SECTIONS.slice(0, 5))}</div>
      <div className="invoice-third-party-terms-column">{renderSections(THIRD_PARTY_TERMS_SECTIONS.slice(5))}</div>
    </div>
    <h3 className="invoice-terms-ack-title">CUSTOMER ACKNOWLEDGEMENT &amp; ACCEPTANCE</h3>
    <p className="invoice-terms-acceptance-notice">{THIRD_PARTY_TERMS_ACCEPTANCE}</p>
    <footer className="invoice-terms-page-footer">
      <strong>JIGUANG TOUR</strong>
      <span>159 Curry Drive, Yellowknife, NT, Canada X1A 0G4</span>
      <span>www.jiguang.ca</span>
    </footer>
  </section>;
}

export function WinterGearTermsPage() {
  const renderSections = (sections: typeof WINTER_GEAR_TERMS_SECTIONS) => sections.map((section) => <section key={section.heading} className="invoice-terms-section">
    <h4>{section.heading}</h4>
    {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
  </section>);

  return <section className="invoice-terms-page invoice-winter-gear-terms-page" aria-label="Winter gear rental terms">
    <header className="invoice-terms-page-header">
      <strong>JIGUANG TOUR</strong>
      <span>4708 NWT Ltd. c/o JiGuang Tour</span>
    </header>
    <h2>WINTER GEAR RENTAL</h2>
    <h3>TERMS &amp; CONDITIONS AND CUSTOMER ACKNOWLEDGEMENT</h3>
    <div className="invoice-winter-gear-terms-columns">
      <div className="invoice-winter-gear-terms-column">{renderSections(WINTER_GEAR_TERMS_SECTIONS.slice(0, 3))}</div>
      <div className="invoice-winter-gear-terms-column">{renderSections(WINTER_GEAR_TERMS_SECTIONS.slice(3))}</div>
    </div>
    <footer className="invoice-terms-page-footer">
      <strong>JIGUANG TOUR</strong>
      <span>159 Curry Drive, Yellowknife, NT, Canada X1A 0G4</span>
      <span>www.jiguang.ca</span>
    </footer>
  </section>;
}
