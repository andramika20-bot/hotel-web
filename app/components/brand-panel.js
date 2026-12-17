import Image from "next/image";
import Logo from "./logo";
import RoomCarousel from "./room-carousel";

export default function BrandPanel({ rooms }) {
  return (
    <section className="login-story" aria-label="Tentang Hotel Arunika">
      <div className="login-story-photo">
        <Image
          src="/images/hotel/lobby.jpg"
          alt="Kolam dan area santai di sebuah hotel tropis"
          fill
          sizes="(max-width: 860px) 100vw, 56vw"
          loading="eager"
          style={{ objectFit: "cover", objectPosition: "center 55%" }}
        />
      </div>
      <a className="brand" href="/login" aria-label="Hotel Arunika">
        <Logo theme="light" />
      </a>

      <div className="story-body">
        <div className="story-copy">
          <p className="eyebrow">Sistem pengelolaan hotel</p>
          <h1><span>Keramahan</span> dimulai dari pengelolaan yang baik.</h1>
          <p className="story-rating">
            <span aria-hidden="true">★★★★★</span>
            <span>Hotel Bintang 5</span>
          </p>
        </div>

        <section className="room-showcase" aria-labelledby="room-showcase-title">
          <div className="room-showcase-heading">
            <div>
              <p className="eyebrow">Kenyamanan untuk setiap perjalanan</p>
              <h2 id="room-showcase-title">Pilihan Kamar</h2>
            </div>
            <span className="room-showcase-count">{rooms.length} tipe</span>
          </div>
          <RoomCarousel rooms={rooms} />
        </section>
      </div>

      <div className="story-bottom">
        <blockquote className="story-quote">
          {/* TODO: Ganti kutipan ini dengan testimoni tamu asli setelah mendapat persetujuan. */}
          <p>“Kenyamanan dan keramahan terasa sejak pertama kami tiba.”</p>
          <cite>— Tamu Hotel Arunika</cite>
        </blockquote>
        <footer className="story-footer">
          © {new Date().getFullYear()} Hotel Arunika · Sistem booking dan operasional
        </footer>
      </div>
    </section>
  );
}
