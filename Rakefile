require "rake/testtask"

# The settings rules, without Rails.
Rake::TestTask.new(:test) do |t|
  t.libs << "test" << "lib"
  t.pattern = "test/radiant_ck_editor_filter/**/*_test.rb"
  t.warning = false
end

# The extension inside Radiant. A separate run, since it boots Rails and
# the tests above don't.
Rake::TestTask.new("test:rails") do |t|
  t.libs << "test" << "lib"
  t.pattern = "test/rails/**/*_test.rb"
  t.warning = false
end

# The Radius tag rules in the editor's script, with Node's test runner
# (Node 18 or later). Without Node they're skipped, except on CI.
desc "Run the JavaScript tests"
task "test:javascript" do
  if system("node", "--version", out: File::NULL, err: File::NULL)
    sh "node", "--test", *Dir["test/javascript/**/*_test.mjs"]
  elsif ENV["CI"]
    abort "The JavaScript tests need Node."
  else
    warn "Node isn't installed, so the JavaScript tests (test/javascript) didn't run."
  end
end

task default: [:test, "test:rails", "test:javascript"]
