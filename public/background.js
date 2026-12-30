// New Year background: stars, city skyline and fireworks
(() => {
  const c = document.getElementById("fx"), g = c.getContext("2d");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const R = (a, b) => a + Math.random() * (b - a);
  let stars = [], sparks = [], next = 0, last = 0;

  function size(){
    c.width = innerWidth; c.height = innerHeight;
    stars = Array.from({length:90}, () => [R(0, c.width), R(0, c.height * .75), R(.4, 1.5)]);
    const W = innerWidth, H = innerHeight * .28;
    let html = "";
    for(let x = 0; x < W;){
      const w = R(36, 80), h = R(H * .3, H * .95);
      html += `<rect x="${x}" y="${H - h}" width="${w}" height="${h}" fill="#0a0820"/>`;
      for(let y = H - h + 10; y < H - 8; y += 16)
        for(let i = x + 8; i < x + w - 8; i += 14)
          if(Math.random() < .22) html += `<rect x="${i}" y="${y}" width="5" height="7" fill="#ffd873" opacity=".55"/>`;
      x += w + 2;
    }
    document.getElementById("city").innerHTML = html;
  }

  function burst(){
    const x = R(c.width * .1, c.width * .9), y = R(c.height * .12, c.height * .5), hue = R(0, 360);
    for(let i = 0; i < 70; i++){
      const a = i / 70 * Math.PI * 2, v = R(40, 150);
      sparks.push({x, y, vx:Math.cos(a) * v, vy:Math.sin(a) * v, life:1, hue});
    }
  }

  function frame(t){
    const dt = Math.min((t - last) / 1000, .05); last = t;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = "#fff";
    for(const [x, y, r] of stars){ g.globalAlpha = calm ? .7 : .45 + .4 * Math.sin(t / 700 + x); g.fillRect(x, y, r, r); }
    if(!calm && t > next){ burst(); next = t + R(700, 1600); }
    sparks = sparks.filter(p => (p.life -= dt * .7) > 0);
    for(const p of sparks){
      p.vy += 45 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      g.globalAlpha = p.life;
      g.fillStyle = `hsl(${p.hue} 100% 68%)`;
      g.beginPath(); g.arc(p.x, p.y, 2, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    if(!calm) requestAnimationFrame(frame);
  }

  addEventListener("resize", () => { size(); if(calm) frame(0); });
  size(); requestAnimationFrame(frame);
})();
