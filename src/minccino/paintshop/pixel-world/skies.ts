// paintshop/pixel-world/skies.ts —— 从 Shader 实验室 pixel-sky 取货的天（标签 pixel-sky-v0.3.27，skies/*.js 原样转成数据；改这里 = 改实验室那边、重新取货）。
// created 2026-12-15 by Claude Opus 5.5（user：「catsup 天空盒收一下货……就搬一下几个2d的」「也搬一个tentative的3d海路」）。键 = 实验室里的 id。
export const LAB_SKIES: Readonly<Record<string, object>> = {
 "pixel_meadow_2d": {
  "name": "像素 · 启程的草原（2D 版）",
  "source": "照宝可梦绿宝石开场的海边草地画（参考图 user 12-15 给的）；原版 = pixel_meadow_classic",
  "sky": {
   "kind": "bands",
   "bands": [
    {
     "above": 0.42,
     "color": "#68c0f8"
    },
    {
     "above": 0.2,
     "color": "#78c8f8"
    },
    {
     "above": 0.09,
     "color": "#88d0f8"
    },
    {
     "above": 0.04,
     "color": "#a8dcf8"
    },
    {
     "above": 0.015,
     "color": "#c4e8f8"
    }
   ],
   "rest": "#e0f4f8",
   "line": {
    "below": 0.004,
    "color": "#f8f8f8"
   }
  },
  "clouds": {
   "kind": "classic",
   "coverage": 0.78,
   "count": 26,
   "scale": 0.4,
   "bumps": [
    3,
    5
   ],
   "jitter": 0.15,
   "base": 0.02,
   "tallChance": 0,
   "colors": [
    "#f8f8f8",
    "#e8e4f8",
    "#d0c8ec"
   ],
   "litReach": 0.3,
   "midReach": 0.9
  },
  "ground": {
   "kind": "meadow",
   "sea": {
    "width": 0.022,
    "jitter": 0.004,
    "jitterFreq": 90,
    "color": "#6890e8",
    "farBand": 0.003,
    "farColor": "#b8d0f8",
    "sparkleFreq": [
     220,
     900
    ],
    "sparkleCut": 0.93,
    "sparkleColor": "#90b0f0"
   },
   "shore": {
    "width": 0.006,
    "jitter": 0.004,
    "jitterFreq": 160,
    "color": "#b0e068"
   },
   "grass": {
    "color": "#80a870",
    "tuftColor": "#689060",
    "tuftScale": 1.6,
    "tuftChance": 0.38,
    "tuftFar": 18
   },
   "tufts2d": {
    "px": 0.0041,
    "cellW": 0.05,
    "cellH": 0.035,
    "from": 0.04,
    "to": 1.6,
    "chance": 0.55,
    "kind": "tuft",
    "color": "#689060",
    "flower": {
     "chance": 0.08,
     "color": "#f8f8f8",
     "center": "#f8d848"
    }
   }
  }
 },
 "pixel_ocean_2d": {
  "name": "像素 · 深蓝的海路（2D 版）",
  "source": "pixel_ocean 的天和海色；云照 classic 的长法（JS 摆圆）",
  "eyeHeight": 1.6,
  "sky": {
   "kind": "bands",
   "bands": [
    {
     "above": 0.42,
     "color": "#2c6ad8"
    },
    {
     "above": 0.2,
     "color": "#3c80e4"
    },
    {
     "above": 0.09,
     "color": "#5698ec"
    },
    {
     "above": 0.04,
     "color": "#78b2f2"
    },
    {
     "above": 0.015,
     "color": "#a4cdf6"
    }
   ],
   "rest": "#cfe4f8",
   "line": {
    "below": 0.004,
    "color": "#f0f6fc"
   }
  },
  "clouds": {
   "kind": "classic",
   "seed": 7,
   "coverage": 0.7,
   "count": 22,
   "scale": 0.55,
   "big": {
    "chance": 0.25,
    "scale": 1.8
   },
   "bumps": [
    3,
    5
   ],
   "jitter": 0.15,
   "base": 0.02,
   "tallChance": 0.45,
   "neck": "fat",
   "growth": [
    3,
    6
   ],
   "tropopause": 0.32,
   "anvil": 0.7,
   "anvilSkew": -0.75,
   "colors": [
    "#fffcf2",
    "#e2eaf4",
    "#b6c6dc"
   ],
   "litReach": 0.3,
   "midReach": 0.9
  },
  "ground": {
   "kind": "flat_sea",
   "horizon": {
    "band": 0.003,
    "color": "#c8e0f8"
   },
   "bands": [
    {
     "below": 0.012,
     "color": "#88b8f8"
    },
    {
     "below": 0.03,
     "color": "#6898f0"
    },
    {
     "below": 0.07,
     "color": "#5080e8"
    },
    {
     "below": 0.16,
     "color": "#406cd8"
    },
    {
     "below": 0.34,
     "color": "#345cc8"
    }
   ],
   "rest": "#2c50b8",
   "sparkle": {
    "band": 0.03,
    "freq": [
     200,
     700
    ],
    "cut": 0.94,
    "color": "#b8d8f8"
   },
   "glints": {
    "px": 0.0041,
    "cellW": 0.06,
    "cellH": 0.012,
    "from": 0.006,
    "to": 0.25,
    "chance": 0.35,
    "kind": "dash",
    "len": 4,
    "color": "lighter"
   }
  }
 },
 "pixel_cloud_sea_2d": {
  "name": "像素 · 云海之上（2D 版）",
  "source": "颜色、锯齿的顶、柱子云的样子照原版 pixel_cloud_sea_classic",
  "sky": {
   "kind": "bands",
   "bands": [
    {
     "above": 0.45,
     "color": "#4880e8"
    },
    {
     "above": 0.25,
     "color": "#5890f0"
    },
    {
     "above": 0.12,
     "color": "#70a8f8"
    },
    {
     "above": 0.05,
     "color": "#90c0f8"
    }
   ],
   "rest": "#b8d8f8"
  },
  "clouds": {
   "kind": "classic",
   "seed": 11,
   "coverage": 0.78,
   "count": 26,
   "style": "classic",
   "jitter": 0.25,
   "base": 0,
   "tallChance": 0.85,
   "colors": [
    "#ffffff",
    "#e0e4f8",
    "#c0c8f0"
   ],
   "litReach": 0.3,
   "midReach": 0.9
  },
  "ground": {
   "kind": "flat_sea",
   "rim": {
    "top": 0.012,
    "jag": [
     0.012,
     0.006
    ],
    "freq": [
     40,
     130
    ],
    "color": "#f8f8ff"
   },
   "horizon": {
    "band": 0.004,
    "color": "#f0f4ff"
   },
   "bands": [
    {
     "below": 0.03,
     "color": "#eceefc"
    },
    {
     "below": 0.1,
     "color": "#d0d4f4"
    }
   ],
   "rest": "#b8c0ec",
   "glints": {
    "px": 0.0041,
    "cellW": 0.07,
    "cellH": 0.016,
    "from": 0.004,
    "to": 1.6,
    "chance": 0.25,
    "kind": "dash",
    "len": 5,
    "color": "lighter"
   }
  }
 },
 "pixel_island_2d": {
  "name": "像素 · 夏天的海岛（2D 版）",
  "source": "pixel_island 的天和海色",
  "sky": {
   "kind": "bands",
   "bands": [
    {
     "above": 0.42,
     "color": "#2f8ef0"
    },
    {
     "above": 0.2,
     "color": "#48a4f4"
    },
    {
     "above": 0.09,
     "color": "#66b8f8"
    },
    {
     "above": 0.04,
     "color": "#8ccaf8"
    },
    {
     "above": 0.015,
     "color": "#b4dcfa"
    }
   ],
   "rest": "#dcf0fc",
   "line": {
    "below": 0.004,
    "color": "#ffffff"
   }
  },
  "clouds": {
   "kind": "classic",
   "seed": 1,
   "coverage": 0.75,
   "count": 20,
   "scale": 0.6,
   "big": {
    "chance": 0.3,
    "scale": 1.6
   },
   "bumps": [
    3,
    5
   ],
   "jitter": 0.15,
   "base": 0.02,
   "squash": 0.6,
   "tallChance": 0,
   "contrail2d": {
    "from": [
     200,
     20
    ],
    "to": [
     150,
     14
    ],
    "width": [
     0.003,
     0.012
    ]
   },
   "colors": [
    "#ffffff",
    "#eaf2f8",
    "#c4d6e6"
   ],
   "litReach": 0.3,
   "midReach": 0.9
  },
  "ground": {
   "kind": "flat_sea",
   "horizon": {
    "band": 0.003,
    "color": "#a8e0f0"
   },
   "bands": [
    {
     "below": 0.012,
     "color": "#3aa0d8"
    },
    {
     "below": 0.03,
     "color": "#30b0d8"
    },
    {
     "below": 0.07,
     "color": "#30c0d0"
    },
    {
     "below": 0.16,
     "color": "#38cccc"
    },
    {
     "below": 0.34,
     "color": "#48d6c8"
    }
   ],
   "rest": "#5ee0c8",
   "sparkle": {
    "band": 0.03,
    "freq": [
     200,
     700
    ],
    "cut": 0.94,
    "color": "#e0f8fc"
   },
   "voronoi": {
    "from": 0.02,
    "to": 0.5,
    "ref": 0.3,
    "cells": [
     0.09,
     0.05
    ],
    "px": 0.0041,
    "color": "#a0f0e8"
   }
  }
 },
 "pixel_y2k_silver": {
  "name": "像素 · Y2K 银白",
  "source": "照 2000 年代中期掌机开机画面、系统菜单那种银白（屏幕和画风工单第 48 件、天空盒工单第 9 件；user「nds可以照着y2k银白这个方向」）；NDS 是 18 位色、平滑渐变，量化交给设备的色深",
  "sky": {
   "kind": "gradient",
   "from": "#f2f6fb",
   "to": "#a8b8d2",
   "span": 1.4,
   "gamma": 0.7
  },
  "clouds": null,
  "ground": {
   "kind": "gradient",
   "near": "#e6eaf0",
   "far": "#acb4c2",
   "span": 1.2,
   "gamma": 0.6
  },
  "glow": {
   "halo": {
    "color": "#e2f2fa",
    "strength": 0.7,
    "width": 0.03
   },
   "core": {
    "color": "#ffffff",
    "width": 0.008,
    "sharpness": 6
   }
  }
 },
 "pixel_ocean": {
  "name": "像素 · 深蓝的海路",
  "source": "天的形状抄启程的草原；海照宝可梦红蓝宝石的海路画（user 12-15「先抄草原的……体现出深蓝广阔的宝可梦感」）；海面 = 照截图量的月牙 + 挪开半块的深月牙",
  "eyeHeight": 1.6,
  "sky": {
   "kind": "bands",
   "bands": [
    {
     "above": 0.42,
     "color": "#2c6ad8"
    },
    {
     "above": 0.2,
     "color": "#3c80e4"
    },
    {
     "above": 0.09,
     "color": "#5698ec"
    },
    {
     "above": 0.04,
     "color": "#78b2f2"
    },
    {
     "above": 0.015,
     "color": "#a4cdf6"
    }
   ],
   "rest": "#cfe4f8",
   "stars": {
    "seed": 3,
    "count": 9000,
    "magMax": 6.5,
    "limit": {
     "zenith": 3.5,
     "horizon": 1.5,
     "gamma": 1
    },
    "lift": 2
   },
   "line": {
    "below": 0.004,
    "color": "#f0f6fc"
   }
  },
  "clouds": {
   "kind": "pillar",
   "seed": 7,
   "cloudBase": 1000,
   "coverage": 0.5,
   "bigScale": 1.2,
   "towerChance": 0.55,
   "growth": [
    2,
    5
   ],
   "tropopause": 14,
   "bigShare": 1,
   "neck": "fat",
   "anvil": 0.7,
   "anvilSkew": -0.75,
   "litCut": 0.6,
   "midCut": 0.15,
   "heightRamp": 0.3,
   "hazeDistance": 67.5,
   "baseSpread": 1.4,
   "baseTiers": 2,
   "baseFront": 0.35,
   "baseWidth": 1.4,
   "baseDepth": 1.8,
   "splitRadius": 4.5,
   "splitDepth": 2,
   "splitAll": true,
   "lodAngle": 0.15,
   "farSmearMax": 1,
   "childSmear": 0.5,
   "branchSmear": 0.35,
   "anvilWidth": 1.3,
   "anvilDepth": 1.8,
   "cloudNear": 18,
   "cloudFar": 90,
   "chain": {
    "stems": 2,
    "frontBrush": "neck",
    "bumps": 3,
    "bumpOffset": 0.85,
    "bumpSize": [
     0.55,
     0.75
    ]
   },
   "placement": {
    "kind": "layers",
    "layers": [
     {
      "salt": 400000,
      "spacing": 3,
      "radius": 15,
      "jitter": 0.9,
      "coverage": 0.45,
      "scale": 0.08,
      "scaleFar": 0.09,
      "towers": false,
      "clear": 1.2,
      "gradient": {
       "towardDeg": 20,
       "amount": 0.12
      }
     },
     {
      "salt": 100000,
      "spacing": 6,
      "from": 15,
      "radius": 90,
      "jitter": 0.9,
      "coverage": 0.42,
      "scale": 0.09,
      "scaleFar": 0.16,
      "towers": false,
      "gradient": {
       "towardDeg": 20,
       "amount": 0.12
      }
     },
     {
      "salt": 200000,
      "spacing": 24,
      "radius": 90,
      "jitter": 0.85,
      "coverage": 0.4,
      "clearBy": "base",
      "gradient": {
       "towardDeg": 200,
       "amount": 0.12
      }
     },
     {
      "salt": 300000,
      "points": [
       [
        -14,
        -29
       ]
      ],
      "scale": 1.6,
      "towers": "always"
     }
    ]
   },
   "light": {
    "mode": "directional",
    "sunAzDeg": -60,
    "sunElevationDeg": 41,
    "windAzDeg": 90,
    "rim": 1.6,
    "shadow": 0.6,
    "translucency": 1.6,
    "transLength": 5,
    "cloudShadow": false,
    "shadowCut": 0.5
   },
   "colors": [
    "#fffcf2",
    "#e2eaf4",
    "#b6c6dc",
    "#93a6c4"
   ],
   "baseThin": 0.12,
   "baseThick": 0.45
  },
  "ground": {
   "kind": "ocean",
   "horizon": {
    "band": 0.003,
    "color": "#c8e0f8"
   },
   "bands": [
    {
     "below": 0.012,
     "color": "#88b8f8"
    },
    {
     "below": 0.03,
     "color": "#6898f0"
    },
    {
     "below": 0.07,
     "color": "#5080e8"
    },
    {
     "below": 0.16,
     "color": "#406cd8"
    },
    {
     "below": 0.34,
     "color": "#345cc8"
    }
   ],
   "rest": "#2c50b8",
   "sparkle": {
    "band": 0.03,
    "freq": [
     200,
     700
    ],
    "cut": 0.94,
    "color": "#b8d8f8"
   },
   "pattern": {
    "kind": "crescent",
    "A": 1.8,
    "c0": -1,
    "t0": 0.7,
    "t1": 2,
    "phi": 0.3927,
    "p": 1,
    "a0": 1,
    "darkUnder": [
     8,
     8
    ],
    "upscale": 4
   },
   "tileSize": 1.6,
   "fresnel": true,
   "bumpMode": "smooth",
   "bump": 0.35,
   "roughness": 0,
   "reflect": {
    "mode": "warp",
    "warp": 8,
    "gain": 5,
    "steps": 3,
    "distortion": 0.2,
    "fresnelPower": 10,
    "shuffle": 0.06
   },
   "specular": {
    "distortion": 2,
    "power": 32,
    "strength": 3,
    "cut": 0.5
   },
   "mip": {
    "axis": "min",
    "power": 1,
    "target": 0.9,
    "step": 1.25
   },
   "ink": {
    "light": "#78a8f8",
    "white": "#e8f4ff",
    "darkFactor": 0.86,
    "weakMix": 0.3
   }
  }
 }
};
