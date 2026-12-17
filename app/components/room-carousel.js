"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const currency = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export default function RoomCarousel({ rooms }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isCompact, setIsCompact] = useState(false);
  const touchStartX = useRef(null);
  const isPaused = isHovered || isFocused;

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compactLayout = window.matchMedia("(max-width: 860px)");
    const updatePreferences = () => {
      setPrefersReducedMotion(motionPreference.matches);
      setIsCompact(compactLayout.matches);
    };

    updatePreferences();
    motionPreference.addEventListener("change", updatePreferences);
    compactLayout.addEventListener("change", updatePreferences);
    return () => {
      motionPreference.removeEventListener("change", updatePreferences);
      compactLayout.removeEventListener("change", updatePreferences);
    };
  }, []);

  useEffect(() => {
    if (prefersReducedMotion || isCompact || isPaused || rooms.length < 2) return undefined;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % rooms.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isCompact, isPaused, prefersReducedMotion, rooms.length]);

  if (rooms.length === 0) {
    return <p className="room-carousel-empty">Belum ada pilihan kamar untuk ditampilkan.</p>;
  }

  const activeRoomIndex = Math.min(activeIndex, rooms.length - 1);
  const room = rooms[activeRoomIndex];
  const prices = rooms.map((item) => item.price);
  const showCheapest = room.price === Math.min(...prices);
  const showLuxury = room.price === Math.max(...prices);

  function moveTo(offset) {
    setActiveIndex((current) => (current + offset + rooms.length) % rooms.length);
  }

  function handleTouchStart(event) {
    touchStartX.current = event.changedTouches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event) {
    if (touchStartX.current === null) return;
    const distance = event.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(distance) > 45) moveTo(distance < 0 ? 1 : -1);
    touchStartX.current = null;
  }

  function handleBlur(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) setIsFocused(false);
  }

  return (
    <div
      className="room-carousel"
      role="region"
      aria-label="Pilihan kamar"
      aria-roledescription="carousel"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={handleBlur}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <article className="login-room-card" aria-live={isPaused ? "polite" : "off"}>
        <div className="login-room-image">
          <Image
            src={room.image}
            alt={room.alt}
            fill
            sizes="(max-width: 860px) 100vw, 390px"
            loading="eager"
            fetchPriority={activeRoomIndex === 0 ? "high" : "auto"}
            draggable={false}
          />
          <div className="room-image-badges">
            {showCheapest && <span>Mulai dari</span>}
            {showLuxury && <span>Termewah</span>}
          </div>
        </div>
        <div className="login-room-details">
          <div className="login-room-heading">
            <h3>{room.label}</h3>
            <p><small>per malam</small>{currency.format(room.price)}</p>
          </div>
          {room.reviewCount > 0 && (
            <p className="carousel-rating" aria-label={`Rating ${room.averageRating} dari 5 berdasarkan ${room.reviewCount} review`}>
              <span aria-hidden="true">★</span> {room.averageRating} <small>({room.reviewCount} review)</small>
            </p>
          )}
        </div>
      </article>

      {rooms.length > 1 && (
        <div className="room-carousel-controls">
          <button className="room-carousel-arrow" type="button" aria-label="Kamar sebelumnya" onClick={() => moveTo(-1)}>
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          <div className="room-carousel-dots" aria-label="Pilih kamar">
            {rooms.map((item, index) => (
              <button
                key={`${item.type}-${item.price}`}
                className={`room-carousel-dot${index === activeRoomIndex ? " is-active" : ""}`}
                type="button"
                aria-label={`Tampilkan ${item.label}`}
                aria-pressed={index === activeRoomIndex}
                onClick={() => setActiveIndex(index)}
              />
            ))}
          </div>
          <button className="room-carousel-arrow" type="button" aria-label="Kamar berikutnya" onClick={() => moveTo(1)}>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
