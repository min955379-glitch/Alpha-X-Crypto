import { SectionHeader } from "../components/SectionHeader";

export function AboutContactPage() {
  return (
    <div className="about-page">
      <section className="about-card">
        <SectionHeader
          eyebrow="About / Contact"
          title="Alpha X Crypto"
          description="An English crypto market analysis workbench for live signals, whale activity, grid paper trading, event predictions, and fund research."
        />

        <div className="about-grid">
          <div className="about-block">
            <h4>Project</h4>
            <p>
              Alpha X Crypto combines Binance public market data, custom SVG charts, Web Worker analysis,
              and IndexedDB persistence in a single front-end application. It is designed for research,
              demonstration, and interaction validation, not for investment advice.
            </p>
            <p>
              Based on SignalAtlas by nemo-crypto (open source). The upstream repository did not include
              a LICENSE file or a copyright notice, so no such file was copied or modified.
            </p>
          </div>

          <div className="about-block">
            <h4>Developer</h4>
            <dl className="about-contact-list">
              <div className="about-contact-item">
                <dt>Name</dt>
                <dd>Muhammad Ibrahim</dd>
              </div>
              <div className="about-contact-item">
                <dt>WhatsApp</dt>
                <dd>
                  <a href="https://wa.me/923485581969" target="_blank" rel="noreferrer">
                    03485581969
                  </a>
                </dd>
              </div>
              <div className="about-contact-item">
                <dt>Email</dt>
                <dd>
                  <a href="mailto:min955379@gmail.com">min955379@gmail.com</a>
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="about-note">
          <strong>Contact</strong>
          <span>
            For questions, suggestions, or support, send a WhatsApp message or an email to the address above.
          </span>
        </div>
      </section>
    </div>
  );
}
