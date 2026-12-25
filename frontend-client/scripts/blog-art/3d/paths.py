"""Where the picture kit reads and writes. Everything it makes (out/, tex_*.png) is git-ignored."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.abspath(HERE + '/../../..')      # frontend-client
REPO = os.path.dirname(SITE)
FONTS = REPO + '/mobile/packages/core/assets/fonts/'
os.makedirs(HERE + '/out', exist_ok=True)
