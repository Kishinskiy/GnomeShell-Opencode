UUID := opencode-launcher@local
SCHEMA_ID := org.gnome.shell.extensions.opencode-launcher
EXT_DIR := $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
SOURCE_FILES := metadata.json extension.js launcher.js prefs.js stylesheet.css

.PHONY: all build install enable uninstall pack clean

all: build

build: schemas/gschemas.compiled

schemas/gschemas.compiled: schemas/$(SCHEMA_ID).gschema.xml
	glib-compile-schemas --strict schemas

install: build
	mkdir -p "$(EXT_DIR)/schemas"
	cp $(SOURCE_FILES) "$(EXT_DIR)/"
	cp schemas/$(SCHEMA_ID).gschema.xml schemas/gschemas.compiled "$(EXT_DIR)/schemas/"
	@echo "Расширение установлено в $(EXT_DIR)"
	@echo "Включите его командой: gnome-extensions enable $(UUID)"

enable: install
	gnome-extensions enable $(UUID)

uninstall:
	-@gnome-extensions disable $(UUID)
	rm -rf "$(EXT_DIR)"

pack: build
	gnome-extensions pack --force --out-dir=. \
		--schema=schemas/$(SCHEMA_ID).gschema.xml \
		--extra-source=launcher.js \
		--extra-source=prefs.js \
		--extra-source=stylesheet.css \
		.

clean:
	rm -f schemas/gschemas.compiled $(UUID).shell-extension.zip
