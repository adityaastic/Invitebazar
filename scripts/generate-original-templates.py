"""
Generate 56 original, self-hosted, code-driven animated Indian invitation templates
for InviteBazar (54 Wedding templates -> bringing Wedding from 88 to 142, plus 2 Retirement
Ceremony templates), inspired by the D:\\template-maker procedural engine.

Produces:
  - public/templates/themes/<theme>.mp4        (12 compact 14s 720x1280 animated H.264+AAC loops + pahadi)
  - public/templates/custom/<slug>/thumbnail.webp (56 unique 540x960 cover thumbnails)
  - public/templates/custom/<slug>/source.json    (56 multi-scene editable RenderScript JSONs)
  - Updates src/data/templates.json idempotently.
"""

import json
import math
import os
import random
import shutil
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(os.getcwd())
PUBLIC_DIR = ROOT / "public"
THEMES_DIR = PUBLIC_DIR / "templates" / "themes"
CUSTOM_DIR = PUBLIC_DIR / "templates" / "custom"
TEMPLATES_JSON = ROOT / "src" / "data" / "templates.json"
TEMPLATE_MAKER_DIR = Path(r"D:\template-maker")
AUDIO_SRC = TEMPLATE_MAKER_DIR / "public" / "assets" / "audio" / "wedding-song.mp3"
FONT_DIR = TEMPLATE_MAKER_DIR / "public" / "fonts"

# Copy bundled fonts to public/fonts/ if needed for Pillow rendering
CINZEL_BOLD = FONT_DIR / "Cinzel-600.ttf"
CINZEL_MED = FONT_DIR / "Cinzel-500.ttf"
CINZEL_REG = FONT_DIR / "Cinzel-400.ttf"
CORMORANT_ITALIC = FONT_DIR / "CormorantGaramond-600-Italic.ttf"
CORMORANT_REG = FONT_DIR / "CormorantGaramond-600.ttf"

WEDDING_CAT_ID = "69243aa5ccfbb8b7982a0237"
RETIREMENT_CAT_ID = "6a8b200197f4ae52e0d6f801"

SUBCAT_IDS = {
    "Wedding Invitation": "69244473ccfbb8b7982a023d",
    "Save The Date": "69244476ccfbb8b7982a023e",
    "Mayra Ceremony": "6a8b1001ccfbb8b7982a0301",
    "Tilak Ceremony": "6a398928ddc80398569f4337",
    "Pool Party": "6a8b1002ccfbb8b7982a0302",
    "Varmai Ceremony": "6a8b1003ccfbb8b7982a0303",
    "Sehra Bandi": "6a8b1004ccfbb8b7982a0304",
    "Satsang Invitation": "6a8b1005ccfbb8b7982a0305",
}

THEMES = {
    "ivory-palace": {
        "bg_top": (252, 245, 229),
        "bg_mid": (246, 232, 204),
        "bg_bot": (232, 206, 166),
        "arch": (176, 134, 58),
        "accent": (145, 36, 36),
        "text_primary": "#751718",
        "text_secondary": "#7A5715",
        "petal": (238, 128, 38),
        "bokeh": (255, 226, 150),
        "style": "palace",
        "dark": False,
    },
    "royal-maroon": {
        "bg_top": (92, 16, 28),
        "bg_mid": (122, 24, 38),
        "bg_bot": (62, 10, 20),
        "arch": (228, 186, 102),
        "accent": (248, 218, 146),
        "text_primary": "#FDE6B0",
        "text_secondary": "#F5D08A",
        "petal": (245, 160, 50),
        "bokeh": (255, 215, 120),
        "style": "mandala",
        "dark": True,
    },
    "krishna-blue": {
        "bg_top": (24, 58, 112),
        "bg_mid": (58, 116, 176),
        "bg_bot": (238, 214, 172),
        "arch": (236, 198, 118),
        "accent": (255, 234, 180),
        "text_primary": "#FFF4D6",
        "text_secondary": "#F8D88A",
        "petal": (244, 145, 168),
        "bokeh": (255, 240, 175),
        "style": "lotus",
        "dark": True,
    },
    "pastel-floral": {
        "bg_top": (253, 241, 240),
        "bg_mid": (248, 224, 226),
        "bg_bot": (234, 240, 232),
        "arch": (196, 154, 108),
        "accent": (176, 78, 96),
        "text_primary": "#6E2E3B",
        "text_secondary": "#8C5B4A",
        "petal": (236, 148, 162),
        "bokeh": (255, 240, 230),
        "style": "floral",
        "dark": False,
    },
    "rajasthani-festive": {
        "bg_top": (255, 242, 218),
        "bg_mid": (248, 206, 146),
        "bg_bot": (224, 124, 72),
        "arch": (168, 42, 34),
        "accent": (148, 28, 26),
        "text_primary": "#7C1816",
        "text_secondary": "#8F4A12",
        "petal": (245, 132, 24),
        "bokeh": (255, 220, 130),
        "style": "toran",
        "dark": False,
    },
    "emerald-gold": {
        "bg_top": (10, 56, 44),
        "bg_mid": (18, 92, 70),
        "bg_bot": (8, 42, 34),
        "arch": (228, 192, 108),
        "accent": (246, 222, 152),
        "text_primary": "#FCE9BA",
        "text_secondary": "#DFC078",
        "petal": (236, 198, 105),
        "bokeh": (255, 235, 160),
        "style": "lantern",
        "dark": True,
    },
    "sunset-beach": {
        "bg_top": (48, 86, 132),
        "bg_mid": (240, 146, 102),
        "bg_bot": (252, 218, 162),
        "arch": (255, 245, 226),
        "accent": (110, 44, 34),
        "text_primary": "#FFFDF8",
        "text_secondary": "#FFE7C2",
        "petal": (255, 190, 130),
        "bokeh": (255, 240, 195),
        "style": "sunset",
        "dark": True,
    },
    "pool-party": {
        "bg_top": (14, 154, 214),
        "bg_mid": (76, 198, 238),
        "bg_bot": (252, 242, 206),
        "arch": (255, 255, 255),
        "accent": (244, 94, 102),
        "text_primary": "#FFFFFF",
        "text_secondary": "#FFF5D4",
        "petal": (255, 114, 128),
        "bokeh": (255, 255, 240),
        "style": "pool",
        "dark": True,
    },
    "sikh-royal": {
        "bg_top": (212, 234, 248),
        "bg_mid": (246, 234, 212),
        "bg_bot": (232, 198, 142),
        "arch": (182, 136, 52),
        "accent": (148, 32, 34),
        "text_primary": "#6E1D1F",
        "text_secondary": "#7D5A18",
        "petal": (244, 152, 54),
        "bokeh": (255, 236, 175),
        "style": "palace",
        "dark": False,
    },
    "paithani-gold": {
        "bg_top": (94, 18, 72),
        "bg_mid": (138, 28, 96),
        "bg_bot": (72, 14, 56),
        "arch": (236, 194, 96),
        "accent": (252, 228, 162),
        "text_primary": "#FDE8B4",
        "text_secondary": "#F2C974",
        "petal": (250, 168, 42),
        "bokeh": (255, 224, 130),
        "style": "mandala",
        "dark": True,
    },
    "midnight-crystal": {
        "bg_top": (14, 28, 64),
        "bg_mid": (28, 52, 106),
        "bg_bot": (10, 20, 48),
        "arch": (222, 192, 126),
        "accent": (244, 226, 184),
        "text_primary": "#FBF0D4",
        "text_secondary": "#DCC184",
        "petal": (228, 206, 154),
        "bokeh": (255, 245, 205),
        "style": "lantern",
        "dark": True,
    },
    "devotional-saffron": {
        "bg_top": (255, 248, 232),
        "bg_mid": (248, 224, 178),
        "bg_bot": (232, 182, 108),
        "arch": (176, 106, 26),
        "accent": (146, 48, 16),
        "text_primary": "#6E230C",
        "text_secondary": "#8C5214",
        "petal": (242, 136, 28),
        "bokeh": (255, 232, 155),
        "style": "toran",
        "dark": False,
    },
}

# 54 Wedding templates (bringing 88 -> 142) + 2 Retirement Ceremony templates = 56 total
CATALOG_SPECS = [
    # --- 28 Wedding Invitation (first one uses D:\template-maker Pahadi!) ---
    ("IM314", "Retirement Ceremony Invitation", "Retirement Ceremony", None, "ivory-palace", 349, 700, 24, None, [], True, "With Photo", "HONORING 35 YEARS", "Mr. Rajesh Sharma", "Celebrating a Glorious Career", "Sunday, 14 March 2027 • 6:30 PM", "The Grand Ballroom, New Delhi"),
    ("IM313", "Sehra Bandi Invitation", "Wedding", "Sehra Bandi", "rajasthani-festive", 299, 600, 20, "1", ["Wedding"], True, "Wedding", "YOU ARE INVITED TO THE", "SEHRA BANDI", "of our beloved son Raghav Khanna", "Saturday, 20 February 2027 • 4:00 PM", "Khanna Residence, New Delhi"),
    ("IM312", "Satsang Invitation", "Wedding", "Satsang Invitation", "devotional-saffron", 299, 600, 20, "1", ["Other Functions"], False, "Wedding", "WITH THE GRACE OF WAHEGURU", "SATSANG", "Shukrana Path & Kirtan — The Bedi Family", "Sunday, 21 February 2027 • 11:00 AM", "Gurudwara Sahib, Chandigarh"),
    ("IM311", "Sikh Sehra Bandi Invitation", "Wedding", "Sehra Bandi", "sikh-royal", 299, 600, 20, "1", ["Wedding"], False, "Wedding", "WITH BLESSINGS OF WAHEGURU", "SEHRA BANDI", "of our beloved son Gurveer Singh", "Sunday, 28 February 2027 • 9:00 AM", "Singh Niwas, Amritsar"),
    ("IM310", "Radha Krishna Wedding Invitation", "Wedding", "Wedding Invitation", "krishna-blue", 799, 1600, 68, "4", ["Wedding", "Haldi", "Mehendi", "Sangeet"], True, "4 functions", "|| SHREE GANESHAYA NAMAH ||", "Meera & Rohan", "invite you to celebrate their wedding", "12 December 2026 • Udaipur", "The Taj Lake Palace, Udaipur"),
    ("IM309", "Beach Sunset Save the Date", "Wedding", "Save The Date", "sunset-beach", 499, 1000, 32, "1", ["Wedding"], True, "Wedding", "SAVE THE DATE", "HASIKA & ROHAN", "ARE GETTING MARRIED", "24 January 2027", "Goa Beach Resort, South Goa"),
    ("IM308", "Marwadi Wedding Invitation", "Wedding", "Wedding Invitation", "rajasthani-festive", 899, 1800, 84, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Baraat", "Reception"], False, "6 functions", "PADHARO SA", "Aarav & Ananya", "Maheshwari Royal Wedding Celebration", "18 – 21 February 2027", "Rambagh Palace, Jaipur"),
    ("IM307", "Creative Botanical Save the Date", "Wedding", "Save The Date", "pastel-floral", 599, 1200, 38, "1", ["Wedding"], True, "With Photo", "SAVE THE DATE", "KABIR & TARA", "Two Hearts, One Forever", "15 February 2027", "Jaipur, Rajasthan"),
    ("IM306", "Sindhi Wedding Invitation", "Wedding", "Wedding Invitation", "ivory-palace", 899, 1800, 92, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Baraat", "Reception", "Other Functions"], False, "7 functions", "JAI JHULELAL", "Kunal & Simran", "Grand Sindhi Wedding Celebrations", "22 – 25 February 2027", "Jhulelal Banquet, Mumbai"),
    ("IM305", "Varmai Ceremony Invitation", "Wedding", "Varmai Ceremony", "paithani-gold", 299, 600, 20, "1", ["Other Functions"], False, "Varmai Only", "SHUBH NIMANTRAN", "VARMAI CEREMONY", "Kulkarni & Deshmukh Families", "Friday, 19 February 2027 • 5:00 PM", "Shubhankaroti Lawns, Pune"),
    ("IM304", "Marathi Wedding Invitation", "Wedding", "Wedding Invitation", "paithani-gold", 899, 1800, 94, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Baraat", "Reception", "Other Functions"], False, "7 functions", "MANGALASHTAK & ANTARPAT", "Omkar & Prajakta", "Traditional Marathi Vivah Sohala", "Sunday, 7 February 2027 • 11:51 AM", "Karve Road Lawns, Pune"),
    ("IM303", "Pahadi Wedding Invitation", "Wedding", "Wedding Invitation", "pahadi-wedding", 899, 1800, 89, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Baraat", "Other Functions"], True, "6 functions", "A | K", "ABHINAV & KRITIKA", "invite you to celebrate their wedding", "Friday, 26 February 2027", "Hotel Span Resort, Manali"),
    ("IM302", "Assamese Wedding Invitation", "Wedding", "Wedding Invitation", "ivory-palace", 899, 1800, 86, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Reception", "Other Functions"], False, "6 functions", "PANI TOLA & BIYA", "Pranjal & Barnali", "Assamese Traditional Wedding Invitation", "Thursday, 11 February 2027", "Gogoi Residence, Guwahati"),
    ("IM301", "3D Trending Royal Wedding Invitation", "Wedding", "Wedding Invitation", "royal-maroon", 899, 1800, 56, "4", ["Wedding", "Haldi", "Mehendi", "Sangeet"], True, "4 functions", "ROYAL WEDDING INVITATION", "Dev & Rhea", "Together with their families", "10 – 12 March 2027", "Umaid Bhawan Palace, Jodhpur"),
    ("IM300", "Bengali Wedding Invitation", "Wedding", "Wedding Invitation", "rajasthani-festive", 799, 1600, 72, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Reception"], False, "5 functions", "SHUBHO BIBAHO", "Sourav & Rituparna", "Traditional Bengali Wedding", "Saturday, 6 February 2027 • 8:30 PM", "Ballygunge Place, Kolkata"),
    ("IM299", "Sunset Cabana Pool Party Invitation", "Wedding", "Pool Party", "pool-party", 299, 600, 20, "1", ["Other Functions"], False, "Pool Party Only", "MAKE A SPLASH!", "POOL PARTY", "Pre-Wedding Sun, Music & Cocktails", "Friday, 12 February 2027 • 12:30 PM", "Poolside Deck, Goa Resort"),
    ("IM298", "Tropical Splash Pool Party Invitation", "Wedding", "Pool Party", "pool-party", 299, 600, 24, "1", ["Other Functions"], False, "Pool Party Only", "DIVE INTO THE FUN", "POOL PARTY", "Aarav & Dia Wedding Bash", "Saturday, 13 February 2027 • 1:00 PM", "Lagoon Lawn, Jaipur"),
    ("IM297", "Marwari Mayra Ceremony Invitation", "Wedding", "Mayra Ceremony", "rajasthani-festive", 299, 600, 20, "1", ["Other Functions"], False, "Mayra Only", "SHUBH MAYRA NIMANTRAN", "MAYRA CEREMONY", "With Warm Blessings of Nanihal", "Thursday, 18 February 2027 • 11:00 AM", "Agarwal Haveli, Bikaner"),
    ("IM296", "Royal Rajasthani Mayra Ceremony", "Wedding", "Mayra Ceremony", "royal-maroon", 299, 600, 20, "1", ["Other Functions"], False, "Mayra Only", "ROYAL FAMILY CELEBRATION", "MAYRA CEREMONY", "Heartfelt Invitation to All Loved Ones", "Friday, 19 February 2027 • 10:30 AM", "Heritage Courtyard, Jodhpur"),
    ("IM295", "3D Royal Palace Wedding Invitation", "Wedding", "Wedding Invitation", "ivory-palace", 899, 1800, 78, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Reception"], True, "5 functions", "SHREE GANESHAYA NAMAH", "Siddharth & Kiara", "Grand Royal Wedding Celebrations", "25 – 27 January 2027", "Suryagarh Palace, Jaisalmer"),
    ("IM294", "Golden Years Retirement Celebration", "Retirement Ceremony", None, "midnight-crystal", 399, 800, 26, None, [], False, "With Photo", "A GRAND TRIBUTE TO", "Mr. Ashok Verma", "Retirement Celebration & Dinner", "Saturday, 27 March 2027 • 7:00 PM", "ITC Maurya, New Delhi"),
    ("IM293", "Pastel Floral Garden Wedding Invitation", "Wedding", "Wedding Invitation", "pastel-floral", 799, 1600, 64, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Reception"], False, "5 functions", "FOREVER BEGINS", "Vihaan & Myra", "Invite you to their Garden Wedding", "14 – 16 February 2027", "The Roseate Lawns, New Delhi"),
    ("IM292", "Rajasthani Heritage Haveli Wedding", "Wedding", "Wedding Invitation", "rajasthani-festive", 899, 1800, 80, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Baraat", "Reception"], True, "6 functions", "KHAMMA GHANI", "Yuvraj & Padmavati", "Royal Rajasthani Vivah Mahotsav", "4 – 6 March 2027", "City Palace Courtyard, Udaipur"),
    ("IM291", "Gujarati Shubh Lagna Wedding Invitation", "Wedding", "Wedding Invitation", "rajasthani-festive", 799, 1600, 70, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Reception"], False, "5 functions", "SHREE GANESHAYA NAMAH", "Parth & Kinjal", "Shubh Lagna Nimantran", "20 – 22 February 2027", "Courtyard Lawns, Ahmedabad"),
    ("IM290", "South Indian Temple Silk Wedding", "Wedding", "Wedding Invitation", "devotional-saffron", 699, 1400, 60, "4", ["Wedding", "Haldi", "Mehendi", "Reception"], False, "4 functions", "SHUBHA MUHURTHAM", "Karthik & Divya", "Traditional South Indian Muhurtham", "Sunday, 14 February 2027 • 9:15 AM", "Sri Krishna Hall, Chennai"),
    ("IM289", "Punjabi Royal Anand Karaj Invitation", "Wedding", "Wedding Invitation", "sikh-royal", 699, 1400, 58, "4", ["Wedding", "Haldi", "Sangeet", "Reception"], True, "4 functions", "IK ONKAR SATNAM", "Harman & Jasleen", "Anand Karaj & Grand Reception", "Saturday, 27 February 2027", "Golden Palms, Ludhiana"),
    ("IM288", "Kashmiri Wazwan Floral Wedding", "Wedding", "Wedding Invitation", "pastel-floral", 699, 1400, 54, "4", ["Wedding", "Mehendi", "Sangeet", "Reception"], False, "4 functions", "WITH WARM BLESSINGS", "Zain & Aafreen", "Kashmiri Wedding & Wazwan Feast", "Sunday, 21 March 2027", "Dal Lake Heritage, Srinagar"),
    ("IM287", "Rajputana Golden Arch Wedding", "Wedding", "Wedding Invitation", "royal-maroon", 899, 1800, 82, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Baraat", "Reception"], True, "6 functions", "ROYAL RAJPUTANA WEDDING", "Ranveer & Nandini", "Celebrate the Grand Union", "8 – 10 March 2027", "Samode Palace, Jaipur"),
    ("IM286", "Emerald & Gold Nikah Wedding Invitation", "Wedding", "Wedding Invitation", "emerald-gold", 649, 1300, 52, "4", ["Wedding", "Mehendi", "Sangeet", "Reception"], True, "4 functions", "BISMILLAHIR RAHMANIR RAHIM", "Ayaan & Zoya", "Nikah Ceremony & Walima", "Saturday, 13 March 2027 • 7:00 PM", "Taj Falaknuma, Hyderabad"),
    ("IM285", "Ivory Pearl Christian Wedding Invitation", "Wedding", "Wedding Invitation", "ivory-palace", 599, 1200, 48, "3", ["Wedding", "Sangeet", "Reception"], False, "3 functions", "HOLY MATRIMONY", "Daniel & Hannah", "Request the Honour of Your Presence", "Saturday, 6 March 2027 • 4:30 PM", "St. Mary's Cathedral, Goa"),
    ("IM284", "Udaipur Lake Palace Wedding Invitation", "Wedding", "Wedding Invitation", "krishna-blue", 799, 1600, 66, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Reception"], True, "5 functions", "DESTINATION WEDDING", "Arjun & Kavya", "Royal Celebrations by the Lake", "19 – 21 March 2027", "Fateh Prakash Palace, Udaipur"),
    ("IM283", "Lotus Pond Botanical Wedding Invitation", "Wedding", "Wedding Invitation", "krishna-blue", 649, 1300, 54, "4", ["Wedding", "Haldi", "Mehendi", "Reception"], False, "4 functions", "TWO SOULS, ONE HEART", "Nikhil & Shruti", "Invite You to Their Wedding", "Sunday, 28 February 2027", "Lotus Greens Resort, Bengaluru"),
    ("IM282", "Velvet Maroon Royal Wedding Invitation", "Wedding", "Wedding Invitation", "royal-maroon", 599, 1200, 52, "4", ["Wedding", "Haldi", "Sangeet", "Reception"], False, "4 functions", "THE GRAND CELEBRATION", "Rohan & Diya", "Cordially Invite Your Family", "12 – 14 March 2027", "The Leela Palace, New Delhi"),
    ("IM281", "Peacock Mandala Festive Wedding", "Wedding", "Wedding Invitation", "emerald-gold", 699, 1400, 62, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Reception"], False, "5 functions", "SHUBH VIVAH", "Aditya & Sanjana", "A Royal Celebration of Love", "5 – 7 March 2027", "JW Marriott, Jaipur"),
    ("IM280", "Sunset Beach Destination Wedding", "Wedding", "Wedding Invitation", "sunset-beach", 599, 1200, 46, "3", ["Wedding", "Haldi", "Sangeet"], False, "3 functions", "BY THE SEA", "Rishabh & Natasha", "Destination Beach Wedding", "26 – 28 February 2027", "W Resort, Vagator, Goa"),
    ("IM279", "Minimalist Gold Foil Wedding Invitation", "Wedding", "Wedding Invitation", "ivory-palace", 499, 1000, 36, "2", ["Wedding", "Reception"], False, "2 functions", "WE ARE GETTING MARRIED", "Karan & Rhea", "Wedding & Evening Reception", "Saturday, 20 March 2027", "Four Seasons, Mumbai"),
    ("IM278", "Traditional Banarasi Brocade Wedding", "Wedding", "Wedding Invitation", "royal-maroon", 649, 1300, 54, "4", ["Wedding", "Haldi", "Mehendi", "Baraat"], False, "4 functions", "SHREE GANESHAYA NAMAH", "Pranav & Sakshi", "Shubh Vivah Samaroh", "15 – 17 February 2027", "Taj Ganges, Varanasi"),
    ("IM277", "Vintage Watercolor Arch Wedding", "Wedding", "Wedding Invitation", "pastel-floral", 549, 1100, 44, "3", ["Wedding", "Mehendi", "Reception"], False, "3 functions", "TOGETHER FOREVER", "Aryan & Naina", "Invite You to Celebrate Love", "Sunday, 7 March 2027", "Chhatarpur Farms, New Delhi"),
    ("IM276", "Royal Baraat Procession Wedding", "Wedding", "Wedding Invitation", "rajasthani-festive", 799, 1600, 68, "5+", ["Wedding", "Haldi", "Mehendi", "Sangeet", "Baraat"], True, "5 functions", "ROYAL BARAAT & VIVAH", "Vikram & Meenakshi", "Grand Heritage Celebrations", "22 – 24 March 2027", "Fairmont Palace, Jaipur"),
    ("IM275", "Midnight Crystal Chandelier Wedding", "Wedding", "Wedding Invitation", "midnight-crystal", 649, 1300, 54, "4", ["Wedding", "Sangeet", "Baraat", "Reception"], True, "4 functions", "A NIGHT OF ELEGANCE", "Siddhant & Ishika", "Wedding & Cocktail Gala", "19 – 20 March 2027", "The Oberoi, Mumbai"),
    # --- Additional Save The Date (+4 -> total 6 new) ---
    ("IM273", "Udaipur Lake Boat Save the Date", "Wedding", "Save The Date", "krishna-blue", 499, 1000, 28, "1", ["Wedding"], False, "Wedding", "SAVE THE DATE", "DEV & ANANYA", "Are Tying the Knot", "18 February 2027", "Udaipur, Rajasthan"),
    ("IM272", "Royal Monogram Gold Save the Date", "Wedding", "Save The Date", "royal-maroon", 449, 900, 25, "1", ["Wedding"], False, "Wedding", "SAVE THE DATE", "A | M", "Arjun & Meera Wedding", "26 March 2027", "New Delhi"),
    ("IM271", "Pastel Rose Garden Save the Date", "Wedding", "Save The Date", "pastel-floral", 399, 800, 24, "1", ["Wedding"], False, "Wedding", "SAVE THE DATE", "NEEL & TANYA", "Celebrate With Us", "11 April 2027", "Bengaluru"),
    ("IM270", "Starry Lantern Night Save the Date", "Wedding", "Save The Date", "midnight-crystal", 449, 900, 26, "1", ["Wedding"], False, "Wedding", "SAVE THE DATE", "KABIR & SANA", "Under the Stars", "22 March 2027", "Hyderabad"),
    # --- Additional Mayra Ceremony (+2 -> total 4) ---
    ("IM269", "Festive Marigold Mayra Ceremony", "Wedding", "Mayra Ceremony", "devotional-saffron", 349, 700, 22, "1", ["Other Functions"], False, "Mayra Only", "SHUBH MAYRA UTSAV", "MAYRA CEREMONY", "Jain & Khandelwal Family", "Wednesday, 17 February 2027 • 11:30 AM", "Royal Courtyard, Jaipur"),
    ("IM268", "Golden Kalash Mayra Invitation", "Wedding", "Mayra Ceremony", "ivory-palace", 349, 700, 22, "1", ["Other Functions"], False, "Mayra Only", "WARM INVITATION", "MAYRA CEREMONY", "Celebrate Maternal Love & Traditions", "Thursday, 25 February 2027 • 10:00 AM", "Singhal Bhawan, Udaipur"),
    # --- Additional Tilak Ceremony (+2 -> total 4) ---
    ("IM267", "Royal Heritage Tilak Ceremony", "Wedding", "Tilak Ceremony", "royal-maroon", 349, 700, 24, "1", ["Other Functions"], False, "Tilak Only", "SHUBH TILAK SAMAROH", "TILAK CEREMONY", "of Chiranjeev Aarav Verma", "Friday, 12 March 2027 • 6:00 PM", "Taj Palace Banquet, Lucknow"),
    ("IM266", "Shubh Tilak & Sagai Invitation", "Wedding", "Tilak Ceremony", "rajasthani-festive", 399, 800, 28, "2", ["Other Functions"], False, "2 functions", "AUSPICIOUS BLESSINGS", "TILAK & SAGAI", "Shukla & Tiwari Families", "Saturday, 13 March 2027 • 5:30 PM", "Grand Heritage, Kanpur"),
    # --- Additional Pool Party (+2 -> total 4) ---
    ("IM265", "Boho Floral Pool Party Invitation", "Wedding", "Pool Party", "sunset-beach", 349, 700, 22, "1", ["Other Functions"], False, "Pool Party Only", "SUN, SIP & CELEBRATE", "POOL PARTY", "Boho Chic Pre-Wedding Splash", "Saturday, 6 March 2027 • 1:00 PM", "Alila Diwa Poolside, Goa"),
    ("IM264", "Summer Cocktail Pool Party", "Wedding", "Pool Party", "pool-party", 349, 700, 22, "1", ["Other Functions"], False, "Pool Party Only", "COOL VIBES & BEATS", "POOL PARTY", "Wedding Weekend Kickoff", "Friday, 19 March 2027 • 12:00 PM", "Cabana Club, Udaipur"),
    # --- Additional Varmai Ceremony (+2 -> total 3) ---
    ("IM263", "Paithani Silk Gold Varmai Ceremony", "Wedding", "Varmai Ceremony", "ivory-palace", 349, 700, 22, "1", ["Other Functions"], False, "Varmai Only", "MANACHE NIMANTRAN", "VARMAI CEREMONY", "Joshi & Gokhale Parivar", "Thursday, 18 February 2027 • 4:30 PM", "Tilak Smarak Hall, Pune"),
    ("IM262", "Peshwai Heritage Varmai Ceremony", "Wedding", "Varmai Ceremony", "rajasthani-festive", 349, 700, 22, "1", ["Other Functions"], False, "Varmai Only", "SHUBH KARYA", "VARMAI CEREMONY", "Traditional Maharashtrian Welcome", "Saturday, 27 February 2027 • 5:00 PM", "Heritage Sabhagruha, Nashik"),
    # --- Additional Sehra Bandi (+2 -> total 4) ---
    ("IM261", "Golden Turban Sehra Bandi Invitation", "Wedding", "Sehra Bandi", "ivory-palace", 349, 700, 22, "1", ["Wedding"], False, "Wedding", "ROYAL GROOM RITUAL", "SEHRA BANDI", "of our beloved son Kabir Malhotra", "Sunday, 7 March 2027 • 3:30 PM", "Malhotra Villa, Gurugram"),
    ("IM260", "Regal Courtyard Sehra Bandi", "Wedding", "Sehra Bandi", "royal-maroon", 349, 700, 22, "1", ["Wedding"], False, "Wedding", "JOIN US FOR THE", "SEHRA BANDI", "of our son Vikramaditya Singh", "Saturday, 20 March 2027 • 4:00 PM", "Royal Courtyard, Jaipur"),
    # --- Additional Satsang Invitation (+2 -> total 3) ---
    ("IM259", "Divine Bhajan Sandhya Satsang", "Wedding", "Satsang Invitation", "devotional-saffron", 299, 600, 20, "1", ["Other Functions"], False, "Satsang Only", "SHREE HARI KRIPA SE", "BHAJAN SANDHYA", "Auspicious Pre-Wedding Satsang", "Friday, 5 March 2027 • 5:00 PM", "Gupta Residence, Jaipur"),
    ("IM258", "Sukhmani Sahib Path & Satsang", "Wedding", "Satsang Invitation", "sikh-royal", 349, 700, 22, "1", ["Other Functions"], False, "Satsang Only", "WAHEGURU JI KA KHALSA", "SUKHMANI SAHIB", "Path, Kirtan & Guru Ka Langar", "Sunday, 14 March 2027 • 10:00 AM", "Model Town Gurudwara, Ludhiana"),
]


def load_font(path: Path, size: int) -> ImageFont.FreeTypeFont:
    if path.exists():
        return ImageFont.truetype(str(path), size=size)
    return ImageFont.load_default()


def hex_to_rgb(hex_str: str) -> tuple[int, int, int]:
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def create_gradient_bg(w: int, h: int, top, mid, bot) -> Image.Image:
    y = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    top_a = np.array(top, dtype=np.float32)
    mid_a = np.array(mid, dtype=np.float32)
    bot_a = np.array(bot, dtype=np.float32)
    upper = np.clip(y * 2.0, 0.0, 1.0)
    lower = np.clip((y - 0.5) * 2.0, 0.0, 1.0)
    col = np.where(
        y <= 0.5,
        top_a * (1 - upper) + mid_a * upper,
        mid_a * (1 - lower) + bot_a * lower,
    )
    arr = np.broadcast_to(col[:, None, :], (h, w, 3)).astype(np.uint8).copy()

    # Soft radial warm center glow
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dist = np.sqrt(((xx - w * 0.5) / (w * 0.65)) ** 2 + ((yy - h * 0.44) / (h * 0.55)) ** 2)
    glow = np.clip(1.0 - dist, 0.0, 1.0) ** 2
    arr = np.clip(arr.astype(np.float32) + glow[:, :, None] * 26.0, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, mode="RGB").convert("RGBA")


def draw_mandala(draw: ImageDraw.ImageDraw, cx: float, cy: float, radius: float, color: tuple, petals: int = 16, alpha: int = 75):
    col = (*color[:3], alpha)
    for r_scale in [1.0, 0.78, 0.55, 0.34]:
        r = radius * r_scale
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=2)
    for i in range(petals):
        ang = (2 * math.pi * i) / petals
        x1 = cx + math.cos(ang) * radius * 0.34
        y1 = cy + math.sin(ang) * radius * 0.34
        x2 = cx + math.cos(ang) * radius * 0.96
        y2 = cy + math.sin(ang) * radius * 0.96
        draw.line([(x1, y1), (x2, y2)], fill=col, width=2)
        px = cx + math.cos(ang) * radius * 0.78
        py = cy + math.sin(ang) * radius * 0.78
        pr = radius * 0.10
        draw.ellipse([px - pr, py - pr, px + pr, py + pr], outline=col, width=2)


def draw_mughal_arch(draw: ImageDraw.ImageDraw, w: int, h: int, arch_color: tuple, accent_color: tuple, style: str):
    mx = int(w * 0.06)
    my = int(h * 0.045)
    # Outer ornamental frame
    draw.rounded_rectangle([mx, my, w - mx, h - my], radius=24, outline=(*arch_color, 185), width=3)
    draw.rounded_rectangle([mx + 10, my + 10, w - mx - 10, h - my - 10], radius=18, outline=(*arch_color, 120), width=1)

    # Scalloped Indian Jharokha / Cusped Arch at top
    cx = w / 2
    arch_top = int(h * 0.095)
    arch_shoulder = int(h * 0.25)
    arch_bottom = int(h * 0.89)
    left_x = int(w * 0.115)
    right_x = w - left_x

    pts = [(left_x, arch_bottom), (left_x, arch_shoulder)]
    # Left cusped curve up to apex
    steps = 40
    for i in range(steps + 1):
        t = i / steps
        x = left_x + (cx - left_x) * t
        base_y = arch_shoulder - (arch_shoulder - arch_top) * (math.sin(t * math.pi * 0.5) ** 0.85)
        scallop = -8 * abs(math.sin(t * math.pi * 5)) if style in ("palace", "mandala", "toran") else 0
        pts.append((x, base_y + scallop))
    for i in range(1, steps + 1):
        t = i / steps
        x = cx + (right_x - cx) * t
        base_y = arch_top + (arch_shoulder - arch_top) * (1 - math.cos(t * math.pi * 0.5) ** 0.85)
        scallop = -8 * abs(math.sin(t * math.pi * 5)) if style in ("palace", "mandala", "toran") else 0
        pts.append((x, base_y + scallop))
    pts.append((right_x, arch_bottom))
    pts.append((left_x, arch_bottom))

    # Soft inner tint
    draw.polygon(pts, fill=(*arch_color, 18))
    draw.line(pts, fill=(*arch_color, 215), width=4)

    # Corner gold floral motifs
    for kx, ky in [(mx + 22, my + 22), (w - mx - 22, my + 22), (mx + 22, h - my - 22), (w - mx - 22, h - my - 22)]:
        draw.ellipse([kx - 9, ky - 9, kx + 9, ky + 9], fill=(*arch_color, 170))
        draw.ellipse([kx - 4, ky - 4, kx + 4, ky + 4], fill=(*accent_color, 210))

    # Top hanging garland / toran or lanterns depending on style
    if style in ("toran", "palace", "floral"):
        garland_colors = [(245, 142, 24), (255, 186, 46), (222, 68, 52), (72, 138, 66)] if style != "floral" else [(238, 154, 168), (246, 198, 206), (122, 166, 132), (218, 178, 122)]
        for i in range(13):
            fx = int(w * (0.08 + 0.84 * (i / 12.0)))
            sag = int(math.sin((i / 12.0) * math.pi) * h * 0.045)
            fy = int(h * 0.055) + sag
            c = garland_colors[i % len(garland_colors)]
            r = 15 if i % 2 == 0 else 12
            draw.ellipse([fx - r, fy - r, fx + r, fy + r], fill=(*c, 225), outline=(255, 245, 220, 120), width=1)
    elif style == "lantern":
        for lx_ratio, drop in [(0.18, 0.14), (0.31, 0.10), (0.69, 0.10), (0.82, 0.14)]:
            lx = int(w * lx_ratio)
            ly = int(h * drop)
            draw.line([(lx, my), (lx, ly)], fill=(*arch_color, 190), width=2)
            draw.ellipse([lx - 26, ly - 8, lx + 26, ly + 44], fill=(255, 220, 130, 48))
            draw.polygon([(lx, ly - 4), (lx + 14, ly + 14), (lx + 10, ly + 34), (lx - 10, ly + 34), (lx - 14, ly + 14)], fill=(*arch_color, 210), outline=(255, 246, 200, 220))
    elif style in ("sunset", "pool"):
        # Horizon water shimmer at bottom
        for row in range(8):
            ry = int(h * (0.78 + row * 0.025))
            rw = int(w * (0.55 - row * 0.04))
            draw.line([(cx - rw / 2, ry), (cx + rw / 2, ry)], fill=(255, 250, 228, 95 - row * 8), width=3)


def build_base_theme_canvas(theme_key: str, w: int, h: int, seed: int = 42) -> Image.Image:
    t = THEMES[theme_key]
    img = create_gradient_bg(w, h, t["bg_top"], t["bg_mid"], t["bg_bot"])
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    # Central subtle mandala halo
    draw_mandala(draw, w * 0.5, h * 0.42, min(w, h) * 0.34, t["arch"], petals=16, alpha=52 if not t["dark"] else 68)
    # Bottom secondary mandala crest
    draw_mandala(draw, w * 0.5, h * 0.85, min(w, h) * 0.16, t["arch"], petals=12, alpha=45)
    # Ornate arch & festive details
    draw_mughal_arch(draw, w, h, t["arch"], t["accent"], t["style"])

    # Soft golden bokeh circles
    rng = random.Random(seed)
    bokeh_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bdraw = ImageDraw.Draw(bokeh_layer)
    for _ in range(28):
        bx = rng.randint(int(w * 0.08), int(w * 0.92))
        by = rng.randint(int(h * 0.08), int(h * 0.92))
        br = rng.randint(6, 24)
        ba = rng.randint(25, 70)
        bdraw.ellipse([bx - br, by - br, bx + br, by + br], fill=(*t["bokeh"], ba))
    bokeh_layer = bokeh_layer.filter(ImageFilter.GaussianBlur(radius=5))

    out = Image.alpha_composite(img, bokeh_layer)
    out = Image.alpha_composite(out, overlay)
    return out


def render_theme_mp4(theme_key: str, out_mp4: Path):
    if out_mp4.exists() and out_mp4.stat().st_size > 50_000:
        print(f"  [cached theme] {out_mp4.name}")
        return

    THEMES_DIR.mkdir(parents=True, exist_ok=True)
    w, h = 720, 1280
    fps = 24
    dur = 14
    total_frames = fps * dur
    t = THEMES[theme_key]

    # Render base at slightly larger size for smooth Ken Burns zoom
    base_large = build_base_theme_canvas(theme_key, int(w * 1.08), int(h * 1.08), seed=hash(theme_key) & 0xFFFF).convert("RGB")
    base_np = np.array(base_large)
    bh, bw = base_np.shape[:2]

    rng = random.Random((hash(theme_key) ^ 0x5A5A) & 0xFFFF)
    petals = [
        {
            "x": rng.uniform(0.05, 0.95) * w,
            "y": rng.uniform(-0.1, 1.0) * h,
            "vy": rng.uniform(22, 52),
            "vx": rng.uniform(-14, 14),
            "rx": rng.randint(5, 11),
            "ry": rng.randint(3, 6),
            "phase": rng.uniform(0, 6.28),
            "alpha": rng.uniform(0.35, 0.72),
        }
        for _ in range(26)
    ]
    sparkles = [
        {
            "x": int(rng.uniform(0.1, 0.9) * w),
            "y": int(rng.uniform(0.1, 0.9) * h),
            "r": rng.randint(2, 5),
            "phase": rng.uniform(0, 6.28),
            "speed": rng.uniform(1.8, 3.8),
        }
        for _ in range(34)
    ]

    tmp_silent = out_mp4.with_suffix(".silent.mp4")
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(str(tmp_silent), fourcc, fps, (w, h))

    petal_bgr = (t["petal"][2], t["petal"][1], t["petal"][0])
    bokeh_bgr = (t["bokeh"][2], t["bokeh"][1], t["bokeh"][0])

    for f in range(total_frames):
        sec = f / fps
        prog = f / max(1, total_frames - 1)
        # Gentle breathing Ken Burns zoom (1.00 -> 1.06 -> 1.00)
        zoom = 1.0 + 0.055 * (0.5 - 0.5 * math.cos(prog * 2 * math.pi))
        crop_w = int(bw / zoom)
        crop_h = int(bh / zoom)
        x0 = (bw - crop_w) // 2
        y0 = (bh - crop_h) // 2
        cropped = base_np[y0 : y0 + crop_h, x0 : x0 + crop_w]
        frame_rgb = cv2.resize(cropped, (w, h), interpolation=cv2.INTER_LINEAR)
        frame = cv2.cvtColor(frame_rgb, cv2.COLOR_RGB2BGR)

        # Draw drifting petals
        overlay = frame.copy()
        for p in petals:
            px = int((p["x"] + p["vx"] * sec + 18 * math.sin(sec * 1.3 + p["phase"])) % w)
            py = int((p["y"] + p["vy"] * sec) % (h + 40) - 20)
            angle = int((sec * 45 + p["phase"] * 57) % 360)
            cv2.ellipse(overlay, (px, py), (p["rx"], p["ry"]), angle, 0, 360, petal_bgr, -1)
        cv2.addWeighted(overlay, 0.55, frame, 0.45, 0, frame)

        # Twinkling golden sparkles
        sp_overlay = frame.copy()
        for sp in sparkles:
            tw = 0.5 + 0.5 * math.sin(sec * sp["speed"] + sp["phase"])
            if tw > 0.35:
                r = max(1, int(sp["r"] * tw))
                cv2.circle(sp_overlay, (sp["x"], sp["y"]), r, bokeh_bgr, -1)
        cv2.addWeighted(sp_overlay, 0.45, frame, 0.55, 0, frame)

        writer.write(frame)

    writer.release()

    # Encode to compact web-friendly H.264 + AAC with wedding music
    cmd = ["ffmpeg", "-y", "-i", str(tmp_silent)]
    if AUDIO_SRC.exists():
        cmd += ["-i", str(AUDIO_SRC), "-map", "0:v:0", "-map", "1:a:0", "-shortest", "-c:a", "aac", "-b:a", "96k"]
    else:
        cmd += ["-an"]
    cmd += [
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "26",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        str(out_mp4),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    tmp_silent.unlink(missing_ok=True)
    size_kb = out_mp4.stat().st_size // 1024
    print(f"  [rendered theme] {out_mp4.name} ({size_kb} KB)")


def prepare_pahadi_theme_mp4(out_mp4: Path):
    if out_mp4.exists() and out_mp4.stat().st_size > 50_000:
        print(f"  [cached pahadi] {out_mp4.name}")
        return
    THEMES_DIR.mkdir(parents=True, exist_ok=True)
    scene1 = TEMPLATE_MAKER_DIR / "public" / "assets" / "scenes" / "scene-1.mp4"
    if not scene1.exists():
        render_theme_mp4("ivory-palace", out_mp4)
        return
    cmd = ["ffmpeg", "-y", "-stream_loop", "1", "-i", str(scene1)]
    if AUDIO_SRC.exists():
        cmd += ["-i", str(AUDIO_SRC), "-map", "0:v:0", "-map", "1:a:0"]
    cmd += [
        "-t", "14",
        "-vf", "scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "26",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-b:a", "96k",
        "-movflags", "+faststart",
        str(out_mp4),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"  [prepared pahadi] {out_mp4.name} ({out_mp4.stat().st_size // 1024} KB)")


def draw_centered_wrapped(draw: ImageDraw.ImageDraw, text: str, cx: float, y: float, font: ImageFont.FreeTypeFont, color: tuple, max_w: int, line_gap: int = 8) -> float:
    words = text.split()
    lines = []
    cur = ""
    for word in words:
        cand = f"{cur} {word}".strip()
        bbox = draw.textbbox((0, 0), cand, font=font)
        if bbox[2] - bbox[0] <= max_w or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    curr_y = y
    for line in lines:
        bbox = draw.textbbox((0, 0), line, font=font)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        draw.text((cx - tw / 2, curr_y), line, font=font, fill=color)
        curr_y += th + line_gap
    return curr_y


def render_template_thumbnail(spec, out_webp: Path, seed: int):
    code, title, cat, subcat, theme_key, disc_p, orig_p, dur, fc, fns, best, desc, top_line, main_name, sub_line, date_line, venue_line = spec
    w, h = 540, 960
    out_webp.parent.mkdir(parents=True, exist_ok=True)

    if theme_key == "pahadi-wedding":
        pahadi_thumb = TEMPLATE_MAKER_DIR / "public" / "assets" / "thumbnails" / "scene-1.jpg"
        if pahadi_thumb.exists():
            img = Image.open(pahadi_thumb).convert("RGBA").resize((w, h), Image.Resampling.LANCZOS)
            t = THEMES["ivory-palace"]
        else:
            img = build_base_theme_canvas("ivory-palace", w, h, seed=seed)
            t = THEMES["ivory-palace"]
    else:
        img = build_base_theme_canvas(theme_key, w, h, seed=seed)
        t = THEMES[theme_key]

    draw = ImageDraw.Draw(img)
    cx = w / 2
    primary_rgb = hex_to_rgb(t["text_primary"])
    secondary_rgb = hex_to_rgb(t["text_secondary"])

    f_top = load_font(CINZEL_MED, 16)
    f_main = load_font(CINZEL_BOLD, 34 if len(main_name) <= 18 else 28)
    f_sub = load_font(CORMORANT_ITALIC, 22)
    f_date = load_font(CINZEL_MED, 18)
    f_venue = load_font(CORMORANT_REG, 19)

    if theme_key == "pahadi-wedding":
        # Keep text cleanly inside the upper cream sky above the couple's heads
        f_mono = load_font(CINZEL_BOLD, 34)
        y = int(h * 0.145)
        y = draw_centered_wrapped(draw, top_line, cx, y, f_mono, (*primary_rgb, 255), int(w * 0.60), line_gap=4)
        y += 8
        draw.line([(cx - 56, y), (cx + 56, y)], fill=(*t["arch"], 210), width=2)
        draw.ellipse([cx - 4, y - 4, cx + 4, y + 4], fill=(*t["arch"], 245))
        y += 14
        y = draw_centered_wrapped(draw, main_name, cx, y, f_main, (*primary_rgb, 255), int(w * 0.80), line_gap=6)
        y += 8
        y = draw_centered_wrapped(draw, sub_line, cx, y, f_sub, (*secondary_rgb, 245), int(w * 0.76), line_gap=4)
        y += 10
        draw_centered_wrapped(draw, date_line, cx, y, f_date, (*primary_rgb, 245), int(w * 0.76), line_gap=4)
    else:
        # Balanced center composition with decorative bottom lotus/mandala seal
        y = int(h * 0.30)
        y = draw_centered_wrapped(draw, top_line, cx, y, f_top, (*secondary_rgb, 240), int(w * 0.72), line_gap=6)
        y += 14
        draw.line([(cx - 64, y), (cx + 64, y)], fill=(*t["arch"], 200), width=2)
        draw.ellipse([cx - 4, y - 4, cx + 4, y + 4], fill=(*t["arch"], 240))
        y += 24

        y = draw_centered_wrapped(draw, main_name, cx, y, f_main, (*primary_rgb, 255), int(w * 0.78), line_gap=10)
        y += 14
        y = draw_centered_wrapped(draw, sub_line, cx, y, f_sub, (*secondary_rgb, 240), int(w * 0.72), line_gap=6)
        y += 24
        draw.line([(cx - 46, y), (cx + 46, y)], fill=(*t["arch"], 175), width=2)
        y += 22
        y = draw_centered_wrapped(draw, date_line, cx, y, f_date, (*primary_rgb, 245), int(w * 0.76), line_gap=6)
        y += 10
        draw_centered_wrapped(draw, venue_line, cx, y, f_venue, (*secondary_rgb, 230), int(w * 0.72), line_gap=6)

        # Decorative crest emblem in lower arch space
        draw_mandala(draw, cx, h * 0.76, 56, t["arch"], petals=12, alpha=145)
        draw.ellipse([cx - 10, h * 0.76 - 10, cx + 10, h * 0.76 + 10], fill=(*t["accent"], 195), outline=(*t["arch"], 230), width=2)

    img.convert("RGB").save(out_webp, "WEBP", quality=84, method=4)


def build_renderscript_json(spec) -> dict:
    code, title, cat, subcat, theme_key, disc_p, orig_p, dur, fc, fns, best, desc, top_line, main_name, sub_line, date_line, venue_line = spec
    t = THEMES["ivory-palace" if theme_key == "pahadi-wedding" else theme_key]
    p_col = t["text_primary"]
    s_col = t["text_secondary"]

    # Scene 1 (0s -> 7.5s): Cover invitation details
    scene1_elements = [
        {
            "type": "text",
            "name": "Invitation-Line",
            "dynamic": True,
            "track": 2,
            "time": 0.4,
            "duration": 6.8,
            "x": "50%",
            "y": "28%",
            "width": "76%",
            "height": "5%",
            "x_alignment": "50%",
            "y_alignment": "50%",
            "font_family": "Cinzel",
            "font_weight": "600",
            "font_size": "3.0 vmin",
            "fill_color": s_col,
            "text": top_line,
            "animations": [
                {"type": "fade", "time": 0, "duration": 0.8},
                {"type": "fade", "time": "end", "duration": 0.6, "reversed": True},
            ],
        },
        {
            "type": "text",
            "name": "Couple-Name",
            "dynamic": True,
            "track": 3,
            "time": 0.7,
            "duration": 6.5,
            "x": "50%",
            "y": "40%",
            "width": "80%",
            "height": "11%",
            "x_alignment": "50%",
            "y_alignment": "50%",
            "font_family": "Cinzel",
            "font_weight": "700",
            "font_size": "6.0 vmin",
            "fill_color": p_col,
            "text": main_name,
            "animations": [
                {"type": "fade", "time": 0, "duration": 0.9},
                {"type": "fade", "time": "end", "duration": 0.6, "reversed": True},
            ],
        },
        {
            "type": "text",
            "name": "Subtitle-Line",
            "dynamic": True,
            "track": 4,
            "time": 1.0,
            "duration": 6.2,
            "x": "50%",
            "y": "52%",
            "width": "76%",
            "height": "7%",
            "x_alignment": "50%",
            "y_alignment": "50%",
            "font_family": "Playfair Display",
            "font_style": "italic",
            "font_weight": "600",
            "font_size": "3.6 vmin",
            "fill_color": s_col,
            "text": sub_line,
            "animations": [
                {"type": "fade", "time": 0, "duration": 0.8},
                {"type": "fade", "time": "end", "duration": 0.6, "reversed": True},
            ],
        },
        {
            "type": "text",
            "name": "Event-Date",
            "dynamic": True,
            "track": 5,
            "time": 1.3,
            "duration": 5.9,
            "x": "50%",
            "y": "63%",
            "width": "78%",
            "height": "6%",
            "x_alignment": "50%",
            "y_alignment": "50%",
            "font_family": "Cinzel",
            "font_weight": "600",
            "font_size": "3.3 vmin",
            "fill_color": p_col,
            "text": date_line,
            "animations": [
                {"type": "fade", "time": 0, "duration": 0.8},
                {"type": "fade", "time": "end", "duration": 0.6, "reversed": True},
            ],
        },
    ]

    # Scene 2 (7.5s -> 14s): Venue & Warm Blessings / Schedule
    scene2_elements = [
        {
            "type": "text",
            "name": "Venue-Heading",
            "dynamic": True,
            "track": 2,
            "time": 0.4,
            "duration": 5.8,
            "x": "50%",
            "y": "30%",
            "width": "76%",
            "height": "6%",
            "x_alignment": "50%",
            "y_alignment": "50%",
            "font_family": "Cinzel",
            "font_weight": "700",
            "font_size": "4.2 vmin",
            "fill_color": p_col,
            "text": "VENUE & DETAILS",
            "animations": [
                {"type": "fade", "time": 0, "duration": 0.8},
                {"type": "fade", "time": "end", "duration": 0.6, "reversed": True},
            ],
        },
        {
            "type": "text",
            "name": "Event-Venue",
            "dynamic": True,
            "track": 3,
            "time": 0.7,
            "duration": 5.5,
            "x": "50%",
            "y": "44%",
            "width": "78%",
            "height": "12%",
            "x_alignment": "50%",
            "y_alignment": "50%",
            "font_family": "Playfair Display",
            "font_weight": "600",
            "font_size": "4.0 vmin",
            "fill_color": s_col,
            "text": venue_line,
            "animations": [
                {"type": "fade", "time": 0, "duration": 0.8},
                {"type": "fade", "time": "end", "duration": 0.6, "reversed": True},
            ],
        },
        {
            "type": "text",
            "name": "RSVP-Line",
            "dynamic": True,
            "track": 4,
            "time": 1.0,
            "duration": 5.2,
            "x": "50%",
            "y": "60%",
            "width": "76%",
            "height": "8%",
            "x_alignment": "50%",
            "y_alignment": "50%",
            "font_family": "Cinzel",
            "font_weight": "500",
            "font_size": "3.0 vmin",
            "fill_color": p_col,
            "text": "WITH BEST COMPLIMENTS FROM ALL FAMILY MEMBERS",
            "animations": [
                {"type": "fade", "time": 0, "duration": 0.8},
                {"type": "fade", "time": "end", "duration": 0.6, "reversed": True},
            ],
        },
    ]

    return {
        "output_format": "mp4",
        "width": 1080,
        "height": 1920,
        "frame_rate": 30,
        "duration": 14,
        "elements": [
            {
                "type": "composition",
                "name": "Scene-1",
                "track": 1,
                "time": 0,
                "duration": 7.5,
                "elements": scene1_elements,
            },
            {
                "type": "composition",
                "name": "Scene-2",
                "track": 1,
                "time": 7.5,
                "duration": 6.5,
                "elements": scene2_elements,
            },
        ],
    }


def slugify(text: str) -> str:
    out = []
    for ch in text.lower():
        if ch.isalnum():
            out.append(ch)
        elif out and out[-1] != "-":
            out.append("-")
    return "".join(out).strip("-")


def main():
    print("1. Rendering 12 compact animated theme MP4s + Pahadi theme...")
    for theme_key in THEMES:
        render_theme_mp4(theme_key, THEMES_DIR / f"{theme_key}.mp4")
    prepare_pahadi_theme_mp4(THEMES_DIR / "pahadi-wedding.mp4")

    print("\n2. Rendering 56 unique thumbnails & RenderScript source.json files...")
    existing = json.loads(TEMPLATES_JSON.read_text(encoding="utf-8"))
    # Keep all original base templates (strip prior custom_ib_ entries for idempotency)
    base_templates = [t for t in existing if not str(t.get("_id", "")).startswith("custom_ib_")]

    base_ts = datetime(2026, 12, 18, 12, 0, 0, tzinfo=timezone.utc)
    new_entries = []

    for idx, spec in enumerate(CATALOG_SPECS):
        code, title, cat, subcat, theme_key, disc_p, orig_p, dur, fc, fns, best, desc, top_line, main_name, sub_line, date_line, venue_line = spec
        full_title = f"{code} | {title}"
        slug = slugify(f"{code}-{title}")
        tid = f"custom_ib_{code.lower()}"
        tdir = CUSTOM_DIR / slug
        thumb_path = tdir / "thumbnail.webp"
        source_path = tdir / "source.json"

        render_template_thumbnail(spec, thumb_path, seed=1000 + idx * 37)
        source_json = build_renderscript_json(spec)
        source_path.write_text(json.dumps(source_json, indent=2), encoding="utf-8")

        video_url = f"/templates/themes/{theme_key}.mp4"
        ts = (base_ts - timedelta(hours=idx * 4)).isoformat().replace("+00:00", "Z")

        if cat == "Wedding":
            cat_ref = [
                {
                    "categoryId": WEDDING_CAT_ID,
                    "categoryName": "Wedding",
                    "subcategories": [
                        {
                            "_id": SUBCAT_IDS[subcat],
                            "name": subcat,
                        }
                    ],
                }
            ]
        else:
            cat_ref = [
                {
                    "categoryId": RETIREMENT_CAT_ID,
                    "categoryName": "Retirement Ceremony",
                    "subcategories": [],
                }
            ]

        entry = {
            "_id": tid,
            "creatomateTemplateId": f"ib-engine-{code.lower()}",
            "title": full_title,
            "description": desc,
            "category": cat_ref,
            "price": orig_p,
            "discountPrice": disc_p,
            "keywords": [
                title,
                subcat or cat,
                f"{subcat or cat} Video Invitation",
                "InviteBazar Original",
                "Indian Video Invitation",
                "WhatsApp Video Invite",
            ],
            "thumbnailUrl": f"/templates/custom/{slug}/thumbnail.webp",
            "status": "published",
            "previewUrl": None,
            "createdAt": ts,
            "updatedAt": ts,
            "s3VideoUrl": video_url,
            "s3JsonUrl": f"/templates/custom/{slug}/source.json",
            "s3HDVideoUrl": video_url,
            "duration": str(dur),
            "slug": slug,
        }
        if fc:
            entry["functionCount"] = fc
        if fns:
            entry["functions"] = fns
        if best:
            entry["isBestSeller"] = True

        new_entries.append(entry)

    combined = new_entries + base_templates
    TEMPLATES_JSON.write_text(json.dumps(combined, indent=2), encoding="utf-8")

    wedding_count = sum(
        1 for t in combined if any(c.get("categoryName") == "Wedding" for c in (t.get("category") or []))
    )
    print(f"\nDone! Generated {len(new_entries)} original InviteBazar templates.")
    print(f"Total templates in templates.json: {len(combined)}")
    print(f"Total Wedding templates: {wedding_count}")


if __name__ == "__main__":
    main()
