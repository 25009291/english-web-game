const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val !== undefined && val !== null) {
      node.setAttribute(key, String(val));
    }
  }
  for (const child of children) {
    if (child) node.appendChild(child);
  }
  return node;
}

const VALID_EXPRESSIONS = new Set([
  'neutral',
  'thinking',
  'happy',
  'proud',
  'surprised',
  'tired',
]);

const EXPRESSION_LABELS_VI = {
  neutral: 'bình thường',
  thinking: 'đang suy nghĩ',
  happy: 'vui vẻ',
  proud: 'tự hào',
  surprised: 'ngạc nhiên',
  tired: 'mệt mỏi',
};

function buildBgAuraLayer(accentColor) {
  const color = /^#[0-9A-Fa-f]{6}$/.test(accentColor || '') ? accentColor : '#10B981';
  return svgEl('g', { id: 'layer-bg-aura', class: 'chibi-layer layer-bg-aura' }, [
    svgEl('circle', {
      cx: 100,
      cy: 112,
      r: 86,
      fill: color,
      'fill-opacity': '0.14',
    }),
    svgEl('circle', {
      cx: 100,
      cy: 112,
      r: 72,
      fill: 'none',
      stroke: color,
      'stroke-opacity': '0.28',
      'stroke-width': '2',
      'stroke-dasharray': '6 6',
    }),
    svgEl('ellipse', {
      cx: 100,
      cy: 196,
      rx: 46,
      ry: 8,
      fill: '#0F172A',
      'fill-opacity': '0.12',
    }),
  ]);
}

function buildBodyLayer(equipped) {
  const hasCoffee = equipped?.accessory === 'acc_coffee_cup';
  return svgEl('g', { id: 'layer-body', class: 'chibi-layer layer-body' }, [
    // Legs
    svgEl('rect', {
      x: 78,
      y: 162,
      width: 16,
      height: 24,
      rx: 7,
      fill: '#334155',
    }),
    svgEl('rect', {
      x: 106,
      y: 162,
      width: 16,
      height: 24,
      rx: 7,
      fill: '#334155',
    }),
    // Shoes
    svgEl('ellipse', {
      cx: 85,
      cy: 188,
      rx: 12,
      ry: 7,
      fill: '#1E293B',
    }),
    svgEl('ellipse', {
      cx: 115,
      cy: 188,
      rx: 12,
      ry: 7,
      fill: '#1E293B',
    }),
    svgEl('path', {
      d: 'M75 188 Q85 183 95 188',
      fill: 'none',
      stroke: '#F8FAFC',
      'stroke-width': '2',
      'stroke-linecap': 'round',
    }),
    svgEl('path', {
      d: 'M105 188 Q115 183 125 188',
      fill: 'none',
      stroke: '#F8FAFC',
      'stroke-width': '2',
      'stroke-linecap': 'round',
    }),
    // Neck
    svgEl('rect', {
      x: 91,
      y: 110,
      width: 18,
      height: 14,
      rx: 6,
      fill: '#F7CBB2',
    }),
    // Torso base
    svgEl('rect', {
      x: 70,
      y: 118,
      width: 60,
      height: 50,
      rx: 20,
      fill: '#FFE0C8',
    }),
    // Left arm
    svgEl('path', {
      d: 'M72 126 Q56 138 60 156',
      fill: 'none',
      stroke: '#FFE0C8',
      'stroke-width': '14',
      'stroke-linecap': 'round',
    }),
    svgEl('circle', {
      cx: 60,
      cy: 158,
      r: 7,
      fill: '#FFE0C8',
    }),
    // Right arm (raised slightly if holding coffee cup)
    svgEl('path', {
      d: hasCoffee ? 'M128 126 Q146 135 144 148' : 'M128 126 Q144 138 140 156',
      fill: 'none',
      stroke: '#FFE0C8',
      'stroke-width': '14',
      'stroke-linecap': 'round',
    }),
    svgEl('circle', {
      cx: hasCoffee ? 144 : 140,
      cy: hasCoffee ? 148 : 158,
      r: 7,
      fill: '#FFE0C8',
    }),
  ]);
}

function buildOutfitLayer(outfitId) {
  const g = svgEl('g', { id: 'layer-outfit', class: 'chibi-layer layer-outfit' });

  if (outfitId === 'outfit_safari_vest') {
    // Cream inner shirt + sleeves
    g.appendChild(svgEl('path', {
      d: 'M68 124 Q100 116 132 124 L135 164 Q100 170 65 164 Z',
      fill: '#F8FAFC',
      stroke: '#CBD5E1',
      'stroke-width': '1.5',
    }));
    // Khaki safari vest panels
    g.appendChild(svgEl('path', {
      d: 'M70 120 L92 120 L94 166 L67 164 Z',
      fill: '#D97706',
    }));
    g.appendChild(svgEl('path', {
      d: 'M108 120 L130 120 L133 164 L106 166 Z',
      fill: '#D97706',
    }));
    // Utility pockets
    g.appendChild(svgEl('rect', {
      x: 72,
      y: 142,
      width: 16,
      height: 14,
      rx: 3,
      fill: '#B45309',
    }));
    g.appendChild(svgEl('rect', {
      x: 112,
      y: 142,
      width: 16,
      height: 14,
      rx: 3,
      fill: '#B45309',
    }));
    // Collar flaps
    g.appendChild(svgEl('polygon', {
      points: '88,118 96,130 82,130',
      fill: '#F59E0B',
    }));
    g.appendChild(svgEl('polygon', {
      points: '112,118 104,130 118,130',
      fill: '#F59E0B',
    }));
    return g;
  }

  if (outfitId === 'outfit_trench_coat') {
    // Cozy turtleneck underneath
    g.appendChild(svgEl('rect', {
      x: 88,
      y: 115,
      width: 24,
      height: 16,
      rx: 5,
      fill: '#1E293B',
    }));
    // Trench coat body
    g.appendChild(svgEl('path', {
      d: 'M65 123 Q100 116 135 123 L140 172 Q100 178 60 172 Z',
      fill: '#D6B084',
      stroke: '#A67C52',
      'stroke-width': '1.5',
    }));
    // Sleeves
    g.appendChild(svgEl('path', {
      d: 'M69 125 Q54 136 59 152',
      fill: 'none',
      stroke: '#C89E6E',
      'stroke-width': '14',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M131 125 Q146 136 141 152',
      fill: 'none',
      stroke: '#C89E6E',
      'stroke-width': '14',
      'stroke-linecap': 'round',
    }));
    // Lapels & belt
    g.appendChild(svgEl('polygon', {
      points: '82,120 100,142 75,138',
      fill: '#E5C7A3',
    }));
    g.appendChild(svgEl('polygon', {
      points: '118,120 100,142 125,138',
      fill: '#E5C7A3',
    }));
    g.appendChild(svgEl('rect', {
      x: 64,
      y: 148,
      width: 72,
      height: 6,
      rx: 2,
      fill: '#92400E',
    }));
    g.appendChild(svgEl('rect', {
      x: 94,
      y: 147,
      width: 12,
      height: 8,
      rx: 2,
      fill: '#FBBF24',
    }));
    return g;
  }

  if (outfitId === 'outfit_diplomat_blazer') {
    // Crisp white dress shirt
    g.appendChild(svgEl('path', {
      d: 'M84 118 L116 118 L112 165 L88 165 Z',
      fill: '#FFFFFF',
    }));
    // Tie
    g.appendChild(svgEl('polygon', {
      points: '97,122 103,122 105,152 100,158 95,152',
      fill: '#DC2626',
    }));
    // Navy blazer
    g.appendChild(svgEl('path', {
      d: 'M66 122 L88 119 L100 144 L112 119 L134 122 L137 167 Q100 172 63 167 Z',
      fill: '#1E3A8A',
      stroke: '#172554',
      'stroke-width': '1.5',
    }));
    // Sleeves
    g.appendChild(svgEl('path', {
      d: 'M69 125 Q54 137 59 152',
      fill: 'none',
      stroke: '#1E3A8A',
      'stroke-width': '14',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M131 125 Q146 137 141 152',
      fill: 'none',
      stroke: '#1E3A8A',
      'stroke-width': '14',
      'stroke-linecap': 'round',
    }));
    // Gold lapel pin & buttons
    g.appendChild(svgEl('circle', { cx: 80, cy: 135, r: 2.8, fill: '#FBBF24' }));
    g.appendChild(svgEl('circle', { cx: 100, cy: 152, r: 2.2, fill: '#FBBF24' }));
    g.appendChild(svgEl('circle', { cx: 100, cy: 161, r: 2.2, fill: '#FBBF24' }));
    return g;
  }

  if (outfitId === 'outfit_surf_hoodie') {
    g.appendChild(svgEl('path', {
      d: 'M66 122 Q100 114 134 122 L137 167 Q100 173 63 167 Z',
      fill: '#0891B2',
      stroke: '#0E7490',
      'stroke-width': '1.5',
    }));
    g.appendChild(svgEl('path', {
      d: 'M69 124 Q55 137 60 153',
      fill: 'none',
      stroke: '#06B6D4',
      'stroke-width': '14',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M131 124 Q145 137 140 153',
      fill: 'none',
      stroke: '#06B6D4',
      'stroke-width': '14',
      'stroke-linecap': 'round',
    }));
    // Wave stripe across chest
    g.appendChild(svgEl('path', {
      d: 'M68 144 Q84 136 100 144 Q116 152 132 144',
      fill: 'none',
      stroke: '#CFFAFE',
      'stroke-width': '5',
      'stroke-linecap': 'round',
    }));
    // Hoodie drawstrings
    g.appendChild(svgEl('path', {
      d: 'M92 120 L92 136 M108 120 L108 136',
      stroke: '#FFFFFF',
      'stroke-width': '2',
      'stroke-linecap': 'round',
    }));
    return g;
  }

  if (outfitId === 'outfit_nyc_jacket') {
    // Varsity jacket body (purple) + white sleeves
    g.appendChild(svgEl('path', {
      d: 'M65 122 Q100 115 135 122 L138 167 Q100 173 62 167 Z',
      fill: '#7C3AED',
      stroke: '#5B21B6',
      'stroke-width': '1.5',
    }));
    g.appendChild(svgEl('path', {
      d: 'M68 124 Q54 136 59 153',
      fill: 'none',
      stroke: '#F8FAFC',
      'stroke-width': '14',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M132 124 Q146 136 141 153',
      fill: 'none',
      stroke: '#F8FAFC',
      'stroke-width': '14',
      'stroke-linecap': 'round',
    }));
    // Snap buttons & varsity "NY" emblem
    g.appendChild(svgEl('line', {
      x1: 100, y1: 120, x2: 100, y2: 168,
      stroke: '#DDD6FE',
      'stroke-width': '2.5',
    }));
    const nyText = svgEl('text', {
      x: 82,
      y: 145,
      'text-anchor': 'middle',
      'font-size': '12',
      'font-weight': '800',
      fill: '#FDE047',
    });
    nyText.textContent = 'NY';
    g.appendChild(nyText);
    return g;
  }

  // Default: outfit_traveler_tee (also fallback if null)
  g.appendChild(svgEl('path', {
    d: 'M68 122 Q100 115 132 122 L134 166 Q100 172 66 166 Z',
    fill: '#3B82F6',
    stroke: '#1D4ED8',
    'stroke-width': '1.5',
  }));
  // Short sleeves
  g.appendChild(svgEl('path', {
    d: 'M70 124 L56 136 L64 144 L75 135 Z',
    fill: '#2563EB',
  }));
  g.appendChild(svgEl('path', {
    d: 'M130 124 L144 136 L136 144 L125 135 Z',
    fill: '#2563EB',
  }));
  // Collar & globe emblem
  g.appendChild(svgEl('path', {
    d: 'M87 119 Q100 128 113 119',
    fill: 'none',
    stroke: '#FFFFFF',
    'stroke-width': '3',
    'stroke-linecap': 'round',
  }));
  g.appendChild(svgEl('circle', {
    cx: 100,
    cy: 143,
    r: 9,
    fill: '#EFF6FF',
    'fill-opacity': '0.92',
  }));
  g.appendChild(svgEl('path', {
    d: 'M94 143 Q100 137 106 143 Q100 149 94 143 Z',
    fill: '#10B981',
  }));
  return g;
}

function buildHeadLayer() {
  return svgEl('g', { id: 'layer-head', class: 'chibi-layer layer-head' }, [
    // Back hair
    svgEl('circle', {
      cx: 100,
      cy: 68,
      r: 45,
      fill: '#3B2B26',
    }),
    // Ears
    svgEl('circle', { cx: 56, cy: 76, r: 9, fill: '#F7CBB2' }),
    svgEl('circle', { cx: 144, cy: 76, r: 9, fill: '#F7CBB2' }),
    // Chibi face
    svgEl('ellipse', {
      cx: 100,
      cy: 75,
      rx: 41,
      ry: 38,
      fill: '#FFE0C8',
    }),
    // Front bangs
    svgEl('path', {
      d: 'M57 68 Q62 32 100 30 Q138 32 143 68 Q132 50 116 56 Q104 42 90 56 Q72 48 57 68 Z',
      fill: '#3B2B26',
    }),
    // Side hair locks
    svgEl('path', {
      d: 'M58 64 Q54 84 62 94 Q65 80 63 66 Z',
      fill: '#3B2B26',
    }),
    svgEl('path', {
      d: 'M142 64 Q146 84 138 94 Q135 80 137 66 Z',
      fill: '#3B2B26',
    }),
    // Hair shine
    svgEl('path', {
      d: 'M78 41 Q100 35 122 41',
      fill: 'none',
      stroke: '#6D4C41',
      'stroke-width': '3',
      'stroke-linecap': 'round',
      'stroke-opacity': '0.65',
    }),
  ]);
}

function buildExpressionLayer(expression) {
  const expr = VALID_EXPRESSIONS.has(expression) ? expression : 'neutral';
  const g = svgEl('g', {
    id: 'layer-expression',
    class: 'chibi-layer layer-expression',
    'data-expression': expr,
  });

  // Soft blush on all except tired
  if (expr !== 'tired') {
    g.appendChild(svgEl('ellipse', {
      cx: 74,
      cy: 86,
      rx: 6.5,
      ry: 3.5,
      fill: '#FB7185',
      'fill-opacity': expr === 'happy' || expr === 'proud' ? '0.48' : '0.28',
    }));
    g.appendChild(svgEl('ellipse', {
      cx: 126,
      cy: 86,
      rx: 6.5,
      ry: 3.5,
      fill: '#FB7185',
      'fill-opacity': expr === 'happy' || expr === 'proud' ? '0.48' : '0.28',
    }));
  }

  if (expr === 'thinking') {
    // Eyebrows (one raised)
    g.appendChild(svgEl('path', {
      d: 'M73 66 Q80 63 87 66',
      fill: 'none',
      stroke: '#3B2B26',
      'stroke-width': '2.4',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M113 62 Q121 57 128 62',
      fill: 'none',
      stroke: '#3B2B26',
      'stroke-width': '2.4',
      'stroke-linecap': 'round',
    }));
    // Eyes looking up-right
    g.appendChild(svgEl('ellipse', { cx: 81, cy: 76, rx: 5.5, ry: 6.5, fill: '#FFFFFF' }));
    g.appendChild(svgEl('circle', { cx: 83, cy: 74, r: 4, fill: '#1E293B' }));
    g.appendChild(svgEl('circle', { cx: 84.5, cy: 72.5, r: 1.4, fill: '#FFFFFF' }));

    g.appendChild(svgEl('ellipse', { cx: 119, cy: 76, rx: 5.5, ry: 6.5, fill: '#FFFFFF' }));
    g.appendChild(svgEl('circle', { cx: 121, cy: 74, r: 4, fill: '#1E293B' }));
    g.appendChild(svgEl('circle', { cx: 122.5, cy: 72.5, r: 1.4, fill: '#FFFFFF' }));

    // Pensive small mouth
    g.appendChild(svgEl('path', {
      d: 'M95 93 Q101 90 107 93',
      fill: 'none',
      stroke: '#7C2D12',
      'stroke-width': '2.4',
      'stroke-linecap': 'round',
    }));

    // Floating question mark
    g.appendChild(svgEl('circle', { cx: 155, cy: 40, r: 12, fill: '#E0F2FE', stroke: '#0284C7', 'stroke-width': '1.8' }));
    const qText = svgEl('text', {
      x: 155,
      y: 45,
      'text-anchor': 'middle',
      'font-size': '15',
      'font-weight': '800',
      fill: '#0284C7',
    });
    qText.textContent = '?';
    g.appendChild(qText);
    return g;
  }

  if (expr === 'happy') {
    // Happy curved eyes
    g.appendChild(svgEl('path', {
      d: 'M74 77 Q81 69 88 77',
      fill: 'none',
      stroke: '#1E293B',
      'stroke-width': '3.2',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M112 77 Q119 69 126 77',
      fill: 'none',
      stroke: '#1E293B',
      'stroke-width': '3.2',
      'stroke-linecap': 'round',
    }));
    // Eyebrows
    g.appendChild(svgEl('path', {
      d: 'M74 64 Q81 61 88 64',
      fill: 'none',
      stroke: '#3B2B26',
      'stroke-width': '2.2',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M112 64 Q119 61 126 64',
      fill: 'none',
      stroke: '#3B2B26',
      'stroke-width': '2.2',
      'stroke-linecap': 'round',
    }));
    // Open happy mouth
    g.appendChild(svgEl('path', {
      d: 'M91 90 Q100 101 109 90 Z',
      fill: '#E11D48',
      stroke: '#7C2D12',
      'stroke-width': '1.6',
      'stroke-linejoin': 'round',
    }));
    return g;
  }

  if (expr === 'proud') {
    // Confident joyful curved eyes
    g.appendChild(svgEl('path', {
      d: 'M74 76 Q81 68 88 76',
      fill: 'none',
      stroke: '#1E293B',
      'stroke-width': '3.2',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M112 76 Q119 68 126 76',
      fill: 'none',
      stroke: '#1E293B',
      'stroke-width': '3.2',
      'stroke-linecap': 'round',
    }));
    // Confident brows
    g.appendChild(svgEl('path', {
      d: 'M73 63 L88 66',
      fill: 'none',
      stroke: '#3B2B26',
      'stroke-width': '2.5',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M127 63 L112 66',
      fill: 'none',
      stroke: '#3B2B26',
      'stroke-width': '2.5',
      'stroke-linecap': 'round',
    }));
    // Big confident smile
    g.appendChild(svgEl('path', {
      d: 'M90 90 Q100 99 110 90',
      fill: 'none',
      stroke: '#7C2D12',
      'stroke-width': '2.8',
      'stroke-linecap': 'round',
    }));
    // Sparkle stars
    g.appendChild(svgEl('path', {
      d: 'M46 46 L49 52 L55 55 L49 58 L46 64 L43 58 L37 55 L43 52 Z',
      fill: '#F59E0B',
    }));
    g.appendChild(svgEl('path', {
      d: 'M154 42 L156 47 L161 49 L156 51 L154 56 L152 51 L147 49 L152 47 Z',
      fill: '#F59E0B',
    }));
    return g;
  }

  if (expr === 'surprised') {
    // High brows
    g.appendChild(svgEl('path', {
      d: 'M73 60 Q81 55 88 60',
      fill: 'none',
      stroke: '#3B2B26',
      'stroke-width': '2.3',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M112 60 Q119 55 127 60',
      fill: 'none',
      stroke: '#3B2B26',
      'stroke-width': '2.3',
      'stroke-linecap': 'round',
    }));
    // Wide round eyes
    g.appendChild(svgEl('circle', { cx: 81, cy: 76, r: 7, fill: '#FFFFFF', stroke: '#1E293B', 'stroke-width': '1.8' }));
    g.appendChild(svgEl('circle', { cx: 81, cy: 76, r: 3, fill: '#1E293B' }));
    g.appendChild(svgEl('circle', { cx: 119, cy: 76, r: 7, fill: '#FFFFFF', stroke: '#1E293B', 'stroke-width': '1.8' }));
    g.appendChild(svgEl('circle', { cx: 119, cy: 76, r: 3, fill: '#1E293B' }));
    // O mouth
    g.appendChild(svgEl('ellipse', {
      cx: 100,
      cy: 93,
      rx: 5,
      ry: 6.5,
      fill: '#E11D48',
      stroke: '#7C2D12',
      'stroke-width': '1.6',
    }));
    // Sweat drop
    g.appendChild(svgEl('path', {
      d: 'M136 58 Q142 66 136 72 Q130 66 136 58 Z',
      fill: '#38BDF8',
    }));
    return g;
  }

  if (expr === 'tired') {
    // Droopy brows
    g.appendChild(svgEl('path', {
      d: 'M72 67 L88 63',
      fill: 'none',
      stroke: '#3B2B26',
      'stroke-width': '2.3',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M128 67 L112 63',
      fill: 'none',
      stroke: '#3B2B26',
      'stroke-width': '2.3',
      'stroke-linecap': 'round',
    }));
    // Swirl / tired eyes
    g.appendChild(svgEl('circle', { cx: 81, cy: 77, r: 5.5, fill: 'none', stroke: '#1E293B', 'stroke-width': '2.2' }));
    g.appendChild(svgEl('path', {
      d: 'M78 77 Q81 74 83 77 Q81 80 79 78',
      fill: 'none',
      stroke: '#1E293B',
      'stroke-width': '2',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('circle', { cx: 119, cy: 77, r: 5.5, fill: 'none', stroke: '#1E293B', 'stroke-width': '2.2' }));
    g.appendChild(svgEl('path', {
      d: 'M116 77 Q119 74 121 77 Q119 80 117 78',
      fill: 'none',
      stroke: '#1E293B',
      'stroke-width': '2',
      'stroke-linecap': 'round',
    }));
    // Wavy tired mouth
    g.appendChild(svgEl('path', {
      d: 'M92 94 Q96 90 100 94 Q104 98 108 94',
      fill: 'none',
      stroke: '#7C2D12',
      'stroke-width': '2.2',
      'stroke-linecap': 'round',
    }));
    // Small sigh puff
    g.appendChild(svgEl('path', {
      d: 'M135 60 Q141 68 135 73 Q129 68 135 60 Z',
      fill: '#94A3B8',
    }));
    return g;
  }

  // Neutral default
  g.appendChild(svgEl('path', {
    d: 'M74 65 Q81 62 88 65',
    fill: 'none',
    stroke: '#3B2B26',
    'stroke-width': '2.2',
    'stroke-linecap': 'round',
  }));
  g.appendChild(svgEl('path', {
    d: 'M112 65 Q119 62 126 65',
    fill: 'none',
    stroke: '#3B2B26',
    'stroke-width': '2.2',
    'stroke-linecap': 'round',
  }));
  g.appendChild(svgEl('circle', { cx: 81, cy: 76, r: 5.2, fill: '#1E293B' }));
  g.appendChild(svgEl('circle', { cx: 79.5, cy: 74, r: 1.8, fill: '#FFFFFF' }));
  g.appendChild(svgEl('circle', { cx: 119, cy: 76, r: 5.2, fill: '#1E293B' }));
  g.appendChild(svgEl('circle', { cx: 117.5, cy: 74, r: 1.8, fill: '#FFFFFF' }));
  g.appendChild(svgEl('path', {
    d: 'M93 91 Q100 96 107 91',
    fill: 'none',
    stroke: '#7C2D12',
    'stroke-width': '2.4',
    'stroke-linecap': 'round',
  }));
  return g;
}

function buildHatLayer(hatId) {
  const g = svgEl('g', { id: 'layer-hat', class: 'chibi-layer layer-hat' });
  if (!hatId) return g;

  if (hatId === 'hat_starter_cap') {
    g.appendChild(svgEl('path', {
      d: 'M59 50 Q64 20 100 20 Q136 20 141 50 Z',
      fill: '#2563EB',
    }));
    g.appendChild(svgEl('path', {
      d: 'M82 22 Q100 18 118 22 L114 48 L86 48 Z',
      fill: '#EFF6FF',
    }));
    g.appendChild(svgEl('path', {
      d: 'M56 50 Q100 42 146 50 Q125 56 100 54 Q75 56 56 50 Z',
      fill: '#1D4ED8',
    }));
    g.appendChild(svgEl('circle', { cx: 100, cy: 35, r: 5, fill: '#F59E0B' }));
    return g;
  }

  if (hatId === 'hat_merlion_visor') {
    // Visor band + brim
    g.appendChild(svgEl('rect', {
      x: 59,
      y: 38,
      width: 82,
      height: 12,
      rx: 6,
      fill: '#10B981',
    }));
    g.appendChild(svgEl('path', {
      d: 'M56 49 Q100 43 144 49 Q124 58 100 56 Q76 58 56 49 Z',
      fill: '#059669',
    }));
    // Cute wave crest badge
    g.appendChild(svgEl('circle', { cx: 100, cy: 43, r: 8, fill: '#ECFDF5', stroke: '#047857', 'stroke-width': '1.5' }));
    g.appendChild(svgEl('path', {
      d: 'M95 45 Q100 37 105 45',
      fill: 'none',
      stroke: '#10B981',
      'stroke-width': '2.4',
      'stroke-linecap': 'round',
    }));
    return g;
  }

  if (hatId === 'hat_pilot_cap') {
    g.appendChild(svgEl('path', {
      d: 'M54 34 Q100 14 146 34 L138 49 L62 49 Z',
      fill: '#1E293B',
    }));
    g.appendChild(svgEl('rect', {
      x: 61,
      y: 41,
      width: 78,
      height: 8,
      fill: '#0F172A',
    }));
    // Gold band & wings badge
    g.appendChild(svgEl('rect', {
      x: 62,
      y: 42,
      width: 76,
      height: 2.5,
      fill: '#FBBF24',
    }));
    g.appendChild(svgEl('path', {
      d: 'M86 32 L100 28 L114 32 L100 36 Z',
      fill: '#FBBF24',
    }));
    g.appendChild(svgEl('path', {
      d: 'M60 49 Q100 45 140 49 Q122 57 100 55 Q78 57 60 49 Z',
      fill: '#020617',
    }));
    return g;
  }

  if (hatId === 'hat_beret_classic') {
    g.appendChild(svgEl('path', {
      d: 'M55 46 Q58 20 104 20 Q148 22 145 45 Q122 39 100 41 Q78 41 55 46 Z',
      fill: '#BE123C',
    }));
    g.appendChild(svgEl('path', {
      d: 'M100 15 L103 21',
      stroke: '#881337',
      'stroke-width': '3',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M60 45 Q100 39 140 44',
      fill: 'none',
      stroke: '#881337',
      'stroke-width': '3',
    }));
    return g;
  }

  if (hatId === 'hat_headphones') {
    // Headband
    g.appendChild(svgEl('path', {
      d: 'M55 72 Q55 24 100 24 Q145 24 145 72',
      fill: 'none',
      stroke: '#334155',
      'stroke-width': '6',
      'stroke-linecap': 'round',
    }));
    // Earcups
    g.appendChild(svgEl('rect', {
      x: 47,
      y: 63,
      width: 14,
      height: 24,
      rx: 7,
      fill: '#0284C7',
      stroke: '#0F172A',
      'stroke-width': '2',
    }));
    g.appendChild(svgEl('rect', {
      x: 139,
      y: 63,
      width: 14,
      height: 24,
      rx: 7,
      fill: '#0284C7',
      stroke: '#0F172A',
      'stroke-width': '2',
    }));
    return g;
  }

  if (hatId === 'hat_aussie_bucket') {
    g.appendChild(svgEl('path', {
      d: 'M62 46 Q66 22 100 22 Q134 22 138 46 Z',
      fill: '#06B6D4',
    }));
    g.appendChild(svgEl('path', {
      d: 'M52 46 Q100 37 148 46 Q130 57 100 55 Q70 57 52 46 Z',
      fill: '#0891B2',
    }));
    g.appendChild(svgEl('path', {
      d: 'M62 42 Q100 37 138 42',
      fill: 'none',
      stroke: '#FDE047',
      'stroke-width': '3',
    }));
    return g;
  }

  if (hatId === 'hat_london_bowler') {
    g.appendChild(svgEl('path', {
      d: 'M60 46 Q62 16 100 16 Q138 16 140 46 Z',
      fill: '#1E293B',
    }));
    g.appendChild(svgEl('rect', {
      x: 61,
      y: 41,
      width: 78,
      height: 5,
      fill: '#3B82F6',
    }));
    g.appendChild(svgEl('ellipse', {
      cx: 100,
      cy: 47,
      rx: 48,
      ry: 6.5,
      fill: '#0F172A',
    }));
    return g;
  }

  if (hatId === 'hat_nyc_beanie') {
    g.appendChild(svgEl('path', {
      d: 'M57 49 Q60 18 100 18 Q140 18 143 49 Z',
      fill: '#8B5CF6',
    }));
    g.appendChild(svgEl('rect', {
      x: 55,
      y: 41,
      width: 90,
      height: 11,
      rx: 5,
      fill: '#6D28D9',
    }));
    g.appendChild(svgEl('circle', {
      cx: 100,
      cy: 15,
      r: 7,
      fill: '#A78BFA',
    }));
    return g;
  }

  if (hatId === 'hat_oxford_grad') {
    // Cap base
    g.appendChild(svgEl('rect', {
      x: 68,
      y: 34,
      width: 64,
      height: 15,
      rx: 4,
      fill: '#1E293B',
    }));
    // Mortarboard diamond top
    g.appendChild(svgEl('polygon', {
      points: '100,14 150,30 100,42 50,30',
      fill: '#0F172A',
      stroke: '#EC4899',
      'stroke-width': '1.5',
    }));
    // Gold tassel
    g.appendChild(svgEl('path', {
      d: 'M100 28 L138 34 L138 56',
      fill: 'none',
      stroke: '#FBBF24',
      'stroke-width': '2.5',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('circle', { cx: 100, cy: 28, r: 3.5, fill: '#FBBF24' }));
    g.appendChild(svgEl('rect', { x: 135, y: 54, width: 6, height: 8, rx: 2, fill: '#F59E0B' }));
    return g;
  }

  return g;
}

function buildAccessoryLayer(accessoryId) {
  const g = svgEl('g', { id: 'layer-accessory', class: 'chibi-layer layer-accessory' });
  if (!accessoryId) return g;

  if (accessoryId === 'acc_starter_backpack') {
    // Visible pack edges behind shoulders + chest straps
    g.appendChild(svgEl('rect', {
      x: 56,
      y: 122,
      width: 13,
      height: 36,
      rx: 6,
      fill: '#0D9488',
    }));
    g.appendChild(svgEl('rect', {
      x: 131,
      y: 122,
      width: 13,
      height: 36,
      rx: 6,
      fill: '#0D9488',
    }));
    // Shoulder straps
    g.appendChild(svgEl('path', {
      d: 'M76 119 L74 162',
      stroke: '#115E59',
      'stroke-width': '5',
      'stroke-linecap': 'round',
    }));
    g.appendChild(svgEl('path', {
      d: 'M124 119 L126 162',
      stroke: '#115E59',
      'stroke-width': '5',
      'stroke-linecap': 'round',
    }));
    // Chest buckle
    g.appendChild(svgEl('path', {
      d: 'M75 138 L125 138',
      stroke: '#115E59',
      'stroke-width': '3',
    }));
    g.appendChild(svgEl('rect', {
      x: 96,
      y: 134,
      width: 8,
      height: 8,
      rx: 2,
      fill: '#F59E0B',
    }));
    return g;
  }

  if (accessoryId === 'acc_camera') {
    // Strap around neck
    g.appendChild(svgEl('path', {
      d: 'M82 118 L92 142 M118 118 L108 142',
      stroke: '#334155',
      'stroke-width': '2.5',
    }));
    // Camera body
    g.appendChild(svgEl('rect', {
      x: 84,
      y: 138,
      width: 32,
      height: 22,
      rx: 5,
      fill: '#1E293B',
      stroke: '#94A3B8',
      'stroke-width': '1.5',
    }));
    g.appendChild(svgEl('rect', {
      x: 94,
      y: 134,
      width: 12,
      height: 5,
      rx: 2,
      fill: '#475569',
    }));
    // Lens
    g.appendChild(svgEl('circle', { cx: 100, cy: 149, r: 7, fill: '#0EA5E9', stroke: '#E2E8F0', 'stroke-width': '2' }));
    g.appendChild(svgEl('circle', { cx: 98, cy: 147, r: 2, fill: '#FFFFFF', 'fill-opacity': '0.8' }));
    return g;
  }

  if (accessoryId === 'acc_sunglasses') {
    // Cool sunglasses resting on eyes
    g.appendChild(svgEl('rect', {
      x: 68,
      y: 69,
      width: 26,
      height: 16,
      rx: 5,
      fill: '#0F172A',
      'fill-opacity': '0.82',
      stroke: '#F59E0B',
      'stroke-width': '2',
    }));
    g.appendChild(svgEl('rect', {
      x: 106,
      y: 69,
      width: 26,
      height: 16,
      rx: 5,
      fill: '#0F172A',
      'fill-opacity': '0.82',
      stroke: '#F59E0B',
      'stroke-width': '2',
    }));
    g.appendChild(svgEl('path', {
      d: 'M94 75 Q100 72 106 75',
      fill: 'none',
      stroke: '#F59E0B',
      'stroke-width': '2.4',
    }));
    g.appendChild(svgEl('path', {
      d: 'M72 73 L79 81 M110 73 L117 81',
      stroke: '#FFFFFF',
      'stroke-opacity': '0.5',
      'stroke-width': '2',
      'stroke-linecap': 'round',
    }));
    return g;
  }

  if (accessoryId === 'acc_passport_bag') {
    // Crossbody strap
    g.appendChild(svgEl('path', {
      d: 'M75 119 L127 162',
      stroke: '#78350F',
      'stroke-width': '4.5',
      'stroke-linecap': 'round',
    }));
    // Pouch
    g.appendChild(svgEl('rect', {
      x: 114,
      y: 150,
      width: 24,
      height: 28,
      rx: 5,
      fill: '#92400E',
      stroke: '#FDE68A',
      'stroke-width': '1.2',
    }));
    // Mini passport emblem
    g.appendChild(svgEl('circle', { cx: 126, cy: 165, r: 5, fill: 'none', stroke: '#FBBF24', 'stroke-width': '1.5' }));
    return g;
  }

  if (accessoryId === 'acc_coffee_cup') {
    // Coffee cup in right hand
    g.appendChild(svgEl('polygon', {
      points: '139,138 157,138 154,160 142,160',
      fill: '#F8FAFC',
      stroke: '#CBD5E1',
      'stroke-width': '1.2',
    }));
    g.appendChild(svgEl('rect', {
      x: 141,
      y: 144,
      width: 14,
      height: 9,
      rx: 1.5,
      fill: '#B45309',
    }));
    g.appendChild(svgEl('rect', {
      x: 137,
      y: 134,
      width: 22,
      height: 5,
      rx: 2,
      fill: '#475569',
    }));
    // Steam wisps
    g.appendChild(svgEl('path', {
      d: 'M144 131 Q142 126 145 122 M151 131 Q153 126 150 122',
      fill: 'none',
      stroke: '#94A3B8',
      'stroke-width': '1.6',
      'stroke-linecap': 'round',
    }));
    return g;
  }

  if (accessoryId === 'acc_red_umbrella') {
    // Umbrella shaft & handle
    g.appendChild(svgEl('path', {
      d: 'M152 104 L144 166 Q142 174 134 170',
      fill: 'none',
      stroke: '#78350F',
      'stroke-width': '3.5',
      'stroke-linecap': 'round',
    }));
    // Umbrella canopy
    g.appendChild(svgEl('path', {
      d: 'M120 108 Q152 72 184 108 Q168 102 152 108 Q136 102 120 108 Z',
      fill: '#DC2626',
      stroke: '#991B1B',
      'stroke-width': '1.5',
    }));
    return g;
  }

  if (accessoryId === 'acc_oxford_scroll') {
    g.appendChild(svgEl('rect', {
      x: 131,
      y: 134,
      width: 14,
      height: 34,
      rx: 6,
      fill: '#FEF3C7',
      stroke: '#D97706',
      'stroke-width': '1.5',
      transform: 'rotate(-16 138 151)',
    }));
    g.appendChild(svgEl('rect', {
      x: 130,
      y: 147,
      width: 16,
      height: 7,
      rx: 2,
      fill: '#EC4899',
      transform: 'rotate(-16 138 151)',
    }));
    g.appendChild(svgEl('circle', {
      cx: 138,
      cy: 151,
      r: 3.2,
      fill: '#FBBF24',
    }));
    return g;
  }

  return g;
}

export function renderChibiSvg({
  equipped = {},
  expression = 'neutral',
  accentColor = '#10B981',
  size = 160,
  className = '',
} = {}) {
  const safeExpr = VALID_EXPRESSIONS.has(expression) ? expression : 'neutral';
  const exprVi = EXPRESSION_LABELS_VI[safeExpr] || 'bình thường';

  const svg = svgEl('svg', {
    viewBox: '0 0 200 220',
    width: size,
    height: Math.round((size * 220) / 200),
    role: 'img',
    'aria-label': `Nhân vật Chibi đang ở trạng thái ${exprVi}`,
    class: ['chibi-svg', className].filter(Boolean).join(' '),
  });

  svg.appendChild(buildBgAuraLayer(accentColor));
  svg.appendChild(buildBodyLayer(equipped));
  svg.appendChild(buildOutfitLayer(equipped?.outfit ?? null));
  svg.appendChild(buildHeadLayer());
  svg.appendChild(buildExpressionLayer(safeExpr));
  svg.appendChild(buildHatLayer(equipped?.hat ?? null));
  svg.appendChild(buildAccessoryLayer(equipped?.accessory ?? null));

  return svg;
}

const STAMP_META = {
  stamp_sg_merlion: {
    city: 'SINGAPORE',
    level: 'A1',
    color: '#10B981',
    labelVi: 'Dấu hộ chiếu Singapore — Merlion',
  },
  stamp_au_opera: {
    city: 'SYDNEY',
    level: 'A2',
    color: '#06B6D4',
    labelVi: 'Dấu hộ chiếu Sydney — Nhà hát Opera',
  },
  stamp_uk_bigben: {
    city: 'LONDON',
    level: 'B1',
    color: '#3B82F6',
    labelVi: 'Dấu hộ chiếu London — Tháp Big Ben',
  },
  stamp_us_liberty: {
    city: 'NEW YORK',
    level: 'B2',
    color: '#8B5CF6',
    labelVi: 'Dấu hộ chiếu New York — Nữ thần Tự do',
  },
  stamp_uk_oxford: {
    city: 'OXFORD',
    level: 'C1',
    color: '#EC4899',
    labelVi: 'Dấu hộ chiếu Oxford — Thư viện Radcliffe',
  },
};

function buildStampEmblem(stampId, color) {
  const g = svgEl('g', { fill: 'none', stroke: color, 'stroke-width': '2.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

  if (stampId === 'stamp_sg_merlion') {
    // Merlion silhouette + waves
    g.appendChild(svgEl('path', {
      d: 'M48 72 Q46 52 54 44 Q58 38 66 41 Q70 45 64 52 Q61 60 66 72 Z',
      fill: color,
      'fill-opacity': '0.18',
    }));
    // Water spray arc
    g.appendChild(svgEl('path', {
      d: 'M68 46 Q78 46 82 58',
      'stroke-dasharray': '3 3',
    }));
    // Waves
    g.appendChild(svgEl('path', { d: 'M36 74 Q46 69 56 74 Q66 79 76 74 Q82 71 86 74' }));
    return g;
  }

  if (stampId === 'stamp_au_opera') {
    // Opera House sails
    g.appendChild(svgEl('path', {
      d: 'M34 72 Q42 44 54 72 Z M50 72 Q60 38 72 72 Z M68 72 Q76 48 86 72 Z',
      fill: color,
      'fill-opacity': '0.18',
    }));
    g.appendChild(svgEl('path', { d: 'M30 75 L90 75' }));
    return g;
  }

  if (stampId === 'stamp_uk_bigben') {
    // Big Ben clock tower
    g.appendChild(svgEl('rect', { x: 52, y: 44, width: 16, height: 32, fill: color, 'fill-opacity': '0.18' }));
    g.appendChild(svgEl('polygon', { points: '52,44 60,28 68,44', fill: color, 'fill-opacity': '0.28' }));
    g.appendChild(svgEl('circle', { cx: 60, cy: 54, r: 5, fill: '#FFFFFF' }));
    g.appendChild(svgEl('path', { d: 'M60 54 L60 51 M60 54 L63 54' }));
    return g;
  }

  if (stampId === 'stamp_us_liberty') {
    // Torch & crown rays
    g.appendChild(svgEl('path', { d: 'M60 32 L60 40 M50 36 L54 42 M70 36 L66 42 M44 45 L51 47 M76 45 L69 47' }));
    g.appendChild(svgEl('path', {
      d: 'M50 74 L54 46 Q60 42 66 46 L70 74 Z',
      fill: color,
      'fill-opacity': '0.18',
    }));
    return g;
  }

  if (stampId === 'stamp_uk_oxford') {
    // Radcliffe dome & book
    g.appendChild(svgEl('path', {
      d: 'M44 68 L44 52 Q60 34 76 52 L76 68 Z',
      fill: color,
      'fill-opacity': '0.18',
    }));
    g.appendChild(svgEl('path', { d: 'M60 34 L60 28 M40 72 Q50 68 60 72 Q70 68 80 72' }));
    return g;
  }

  // Generic globe fallback
  g.appendChild(svgEl('circle', { cx: 60, cy: 54, r: 18 }));
  g.appendChild(svgEl('path', { d: 'M42 54 L78 54 M60 36 Q70 54 60 72 Q50 54 60 36' }));
  return g;
}

export function renderPassportStampSvg(stampId, unlocked = true) {
  const meta = STAMP_META[stampId] || {
    city: 'PASSPORT',
    level: '★',
    color: '#64748B',
    labelVi: 'Dấu hộ chiếu',
  };
  const strokeColor = unlocked ? meta.color : '#94A3B8';

  const svg = svgEl('svg', {
    viewBox: '0 0 120 120',
    width: 108,
    height: 108,
    role: 'img',
    'aria-label': `${meta.labelVi}${unlocked ? ' (Đã mở)' : ' (Chưa mở)'}`,
    class: `passport-stamp-svg ${unlocked ? 'unlocked' : 'locked'}`,
  });

  if (!unlocked) {
    svg.setAttribute('opacity', '0.52');
  }

  // Outer stamp ring
  svg.appendChild(svgEl('circle', {
    cx: 60,
    cy: 60,
    r: 52,
    fill: strokeColor,
    'fill-opacity': unlocked ? '0.09' : '0.04',
    stroke: strokeColor,
    'stroke-width': '3',
    'stroke-dasharray': unlocked ? 'none' : '5 4',
  }));
  svg.appendChild(svgEl('circle', {
    cx: 60,
    cy: 60,
    r: 44,
    fill: 'none',
    stroke: strokeColor,
    'stroke-width': '1.2',
  }));

  // City emblem
  svg.appendChild(buildStampEmblem(stampId, strokeColor));

  // City title at top arc / banner
  const topText = svgEl('text', {
    x: 60,
    y: 25,
    'text-anchor': 'middle',
    'font-size': '9.5',
    'font-weight': '800',
    'letter-spacing': '0.8',
    fill: strokeColor,
  });
  topText.textContent = meta.city;
  svg.appendChild(topText);

  // Level badge at bottom
  const bottomText = svgEl('text', {
    x: 60,
    y: 94,
    'text-anchor': 'middle',
    'font-size': '10',
    'font-weight': '700',
    fill: strokeColor,
  });
  bottomText.textContent = unlocked ? `CEFR ${meta.level} ✓` : `CEFR ${meta.level} 🔒`;
  svg.appendChild(bottomText);

  return svg;
}
