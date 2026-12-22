const slides = [...document.querySelectorAll('.slide')]
const navigation = document.querySelector('.slide-nav')
const previous = document.querySelector('#previous')
const next = document.querySelector('#next')
const position = document.querySelector('#position')
let current = 0

function showSlide(index) {
  current = Math.max(0, Math.min(index, slides.length - 1))
  slides.forEach((slide, i) => {
    slide.hidden = i !== current
  })
  previous.disabled = current === 0
  next.disabled = current === slides.length - 1
  position.textContent = `Slide ${current + 1} of ${slides.length}`
}

navigation.hidden = false
previous.addEventListener('click', () => showSlide(current - 1))
next.addEventListener('click', () => showSlide(current + 1))
window.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') showSlide(current - 1)
  if (event.key === 'ArrowRight') showSlide(current + 1)
})
showSlide(0)
