require "rails-html-sanitizer"

module RadiantCkEditorFilter
  # Text written by a member of the public site with the small editor
  # (radiant_ck_editor_filter/_member_editor), made safe to show and to
  # email. Whatever is sent in its place, only what the editor's buttons
  # make is kept: paragraphs, line breaks, bold, italic, underline, lists
  # and links to web and email addresses. Radius tags never survive, since
  # they could show members-only pages or other readers' details.
  module MemberText
    TAGS = %w[p br strong b em i u ul ol li a].freeze
    LINK = %r{\A(?:https?://|mailto:)}i
    ADDRESS = %r{https?://[^\s<>"]+[^\s<>"'.,;:!?)\]]}i

    class Scrubber < Rails::HTML::PermitScrubber
      def initialize
        super
        self.tags = TAGS
        self.attributes = %w[href]
      end

      protected

      # A "<" in an address is encoded: written out as it is, it could
      # start a Radius tag.
      def scrub_attributes(node)
        super
        return unless (href = node["href"])

        href = href.strip.gsub(/[<>]/, "<" => "%3C", ">" => "%3E")
        LINK.match?(href) ? node["href"] = href : node.remove_attribute("href")
      end
    end

    # The text, cleaned; "" if there's nothing to read in it, such as the
    # empty paragraph an empty editor gives.
    def self.clean(html)
      clean = Rails::HTML5::SafeListSanitizer.new.sanitize(html.to_s, scrubber: Scrubber.new).to_s
      text = Nokogiri::HTML5.fragment(clean)
      return "" if text.text.gsub(/[[:space:]]/, "").empty?

      link_addresses(text)
      text.to_html.gsub(%r{<(?=/?\w+:)}, "&lt;").strip
    end

    # Makes links of web addresses that aren't: the editor does for typed
    # ones, but not for those within pasted text.
    def self.link_addresses(text)
      text.xpath(".//text()[not(ancestor::a)]").each do |node|
        next unless node.text.match?(ADDRESS)

        parts = node.text.split(/(#{ADDRESS})/o).map do |part|
          escaped = ERB::Util.html_escape(part)
          part.match?(/\A#{ADDRESS}\z/o) ? %(<a href="#{escaped}">#{escaped}</a>) : escaped
        end
        node.replace(Nokogiri::HTML5.fragment(parts.join))
      end
    end
    private_class_method :link_addresses
  end
end
