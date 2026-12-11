/**
 * app-swiper.js
 * Galerías de DriblaKicks con Swiper (librería local js/swiper-bundle.min.js, sin CDN).
 * Misma estructura de la práctica 261121:
 *  1. Carrusel principal (hero) con "Effect fade": solo se inicia si existe .mySwiper.
 *  2. Galería destacada con "Effect coverflow" (.galeriaSwiper).
 */

/* 1. Carrusel principal (hero) · Effect fade */
if (document.querySelector('.mySwiper')) {
  const heroSwiper = new Swiper('.mySwiper', {
    loop: true,
    autoplay: {
      delay: 5000,
      disableOnInteraction: false,
    },
    effect: 'fade',
    grabCursor: true,
    fadeEffect: {
      crossFade: true,
    },
    pagination: {
      el: '.mySwiper .swiper-pagination',
      clickable: true,
    },
    navigation: {
      nextEl: '.mySwiper .swiper-button-next',
      prevEl: '.mySwiper .swiper-button-prev',
    },
    keyboard: {
      enabled: true,
    },
  });
}

/* 2. Galería destacada · Effect coverflow con autoplay */
const galeriaSwiper = new Swiper('.galeriaSwiper', {
  rewind: true, // Con 4 fotos "loop" genera avisos; rewind vuelve a la primera al terminar.
  autoplay: {
    delay: 3000,
    disableOnInteraction: false,
    pauseOnMouseEnter: true,
  },
  effect: 'coverflow',
  grabCursor: true,
  centeredSlides: true,
  slidesPerView: 'auto',
  coverflowEffect: {
    rotate: 50,
    stretch: 0,
    depth: 100,
    modifier: 1,
    slideShadows: true,
  },
  pagination: {
    el: '.galeriaSwiper .swiper-pagination',
    clickable: true,
  },
  navigation: {
    nextEl: '.galeriaSwiper .swiper-button-next',
    prevEl: '.galeriaSwiper .swiper-button-prev',
  },
  keyboard: {
    enabled: true,
  },
});
