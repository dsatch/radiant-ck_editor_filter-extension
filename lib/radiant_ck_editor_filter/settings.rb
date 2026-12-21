module RadiantCkEditorFilter
  # The site's own editor set-up, as settings (Dean, 21 December 2026).
  # NZFFA's and Specialty Timbers' sites edited the gem's script for
  # these: an editing stylesheet (/css/2019-shared-with-ckeditor.css) and
  # extra special characters (macrons, e caron and a tick). Both are blank
  # by default.
  module Settings
    # The settings, described in the locale (radiant_ck_editor_filter.about).
    KEYS = %w[ck_editor.contents_css ck_editor.special_characters].freeze

    module_function

    # The extra special characters: each one written, separated by spaces,
    # once each, in order.
    def special_characters(value) = value.to_s.split.uniq

    # Adds the settings to Radiant's, unless they're there already.
    def register(registry)
      KEYS.each do |key|
        next if registry[key] && !registry[key].empty?

        registry[key] = ::Radiant::Config::Definition.new(default: "", allow_blank: true)
      end
    end
  end
end
