module RadiantCkEditorFilter
  # The site's own editor set-up, as settings (Dean, 21 December 2026).
  # NZFFA's and Specialty Timbers' sites edited the gem's script for
  # these: an editing stylesheet (/css/2019-shared-with-ckeditor.css) and
  # extra special characters (macrons, e caron and a tick). The classes a
  # table can be given came later (1 January 2027). All are blank by default.
  module Settings
    # The settings, described in the locale (radiant_ck_editor_filter.about).
    KEYS = %w[ck_editor.contents_css ck_editor.special_characters ck_editor.table_styles].freeze

    module_function

    # The extra special characters: each one written, separated by spaces,
    # once each, in order.
    def special_characters(value) = value.to_s.split.uniq

    # The styles for tables, separated by commas: each a class, or classes,
    # with a name for the menu if it's given one, as "Prices = px4 wide".
    def table_styles(value)
      value.to_s.split(/[,\n]/).filter_map do |style|
        name, classes = style.split("=", 2).map(&:strip)
        next unless name

        classes = (classes || name).split.grep(/\A[^\s"'<>&{}]+\z/).uniq
        { name: name.empty? ? classes.join(" ") : name, classes: } if classes.any?
      end.uniq { _1[:classes].sort }
    end

    # Adds the settings to Radiant's, unless they're there already.
    def register(registry)
      KEYS.each do |key|
        next if registry[key] && !registry[key].empty?

        registry[key] = ::Radiant::Config::Definition.new(default: "", allow_blank: true)
      end
    end
  end
end
