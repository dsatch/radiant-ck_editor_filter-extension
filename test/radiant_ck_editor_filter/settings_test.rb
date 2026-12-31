require "minitest/autorun"
require "radiant_ck_editor_filter/settings"

module RadiantCkEditorFilter
  class SettingsTest < Minitest::Test
    def test_special_characters_are_separated_by_spaces_once_each_in_order
      assert_equal %w[ā Ā ē ✓], Settings.special_characters("ā  Ā\nē ✓ ā")
      assert_equal [], Settings.special_characters(nil)
      assert_equal [], Settings.special_characters("  ")
    end

    def test_table_styles_are_classes_with_a_name_if_they_have_one
      assert_equal [{ name: "px1", classes: ["px1"] }, { name: "Floating box", classes: %w[px1 floatbox] }, { name: "wide", classes: ["wide"] }],
                   Settings.table_styles("px1, Floating box = px1  floatbox,, = wide\n, Again = px1, Empty =")
      assert_equal [], Settings.table_styles(nil)
      assert_equal [], Settings.table_styles('"><script>')
    end

    # Radiant's Radiant::Config::Definition, as far as register needs it.
    class Definition
      attr_reader :options

      def initialize(options) = @options = options
      def empty? = options.empty?
    end

    def test_register_adds_each_setting_unless_it_is_already_defined
      stub_definition do
        registry = { "ck_editor.contents_css" => Definition.new({ default: "/mine.css" }) }
        Settings.register(registry)
        assert_equal({ default: "/mine.css" }, registry["ck_editor.contents_css"].options)
        assert_equal({ default: "", allow_blank: true }, registry["ck_editor.special_characters"].options)
      end
    end

    private

    def stub_definition
      Object.const_set(:Radiant, Module.new) unless defined?(::Radiant)
      ::Radiant.const_set(:Config, Module.new) unless defined?(::Radiant::Config)
      ::Radiant::Config.const_set(:Definition, Definition) unless defined?(::Radiant::Config::Definition)
      yield
    end
  end
end
