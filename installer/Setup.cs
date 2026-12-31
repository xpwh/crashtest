// Installiert Crashtest als Skill für Claude Code. Bauen mit bauen.cmd, läuft auf Windows 10 und 11 ohne weitere Pakete.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Shapes;
using System.Xml;
using Microsoft.Win32;
using Path = System.IO.Path;
using Form = System.Windows.Shapes.Path;

[assembly: AssemblyTitle("Crashtest Setup")]
[assembly: AssemblyProduct("Crashtest")]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyInformationalVersion("0.1.0-beta")]
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.7.2")]

public class Halt : Exception { public Halt(string text) : base(text) { } }

public static class Einbau
{
    const string Quelle = "https://codeload.github.com/xpwh/crashtest/zip/refs/heads/main";
    const string Marke = ".crashtest-setup"; // Nur Ordner mit dieser Datei stammen von diesem Programm und dürfen ersetzt werden.
    static readonly bool Deutsch = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "de";
    public static string T(string de, string en) { return Deutsch ? de : en; }

    public static string Basis { get { var eigen = Environment.GetEnvironmentVariable("CLAUDE_CONFIG_DIR"); return string.IsNullOrEmpty(eigen) ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".claude") : Path.GetFullPath(eigen); } }
    public static string Ziel { get { return Path.Combine(Basis, "skills", "crashtest"); } }
    public static bool Vorhanden { get { return File.Exists(Path.Combine(Ziel, Marke)); } }

    // Alle Browser, die sich bei Windows angemeldet haben. Gesteuert wird später einer davon, siehe scripts/browser.mjs.
    public static string Browser()
    {
        var namen = new List<string>();
        foreach (var wurzel in new[] { Registry.CurrentUser, Registry.LocalMachine })
            using (var liste = wurzel.OpenSubKey(@"SOFTWARE\Clients\StartMenuInternet"))
                foreach (var name in liste == null ? new string[0] : liste.GetSubKeyNames())
                    using (var befehl = liste.OpenSubKey(name + @"\shell\open\command"))
                    {
                        var pfad = Regex.Match(befehl == null ? "" : befehl.GetValue("") as string ?? "", @"^""?(.+?\.exe)", RegexOptions.IgnoreCase).Groups[1].Value;
                        if (!name.StartsWith("IEXPLORE", StringComparison.OrdinalIgnoreCase) && pfad != "" && File.Exists(pfad)) namen.Add(Regex.Replace(name, @"-[0-9A-F]{12,}$|\.exe$", "", RegexOptions.IgnoreCase));
                    }
        return namen.Count == 0 ? null : string.Join(", ", namen.Distinct());
    }

    public static string Node() { try { return Starte("--version", 10000).Trim(); } catch { return null; } }
    public static bool NodeReicht(string version) { var zahl = Regex.Match(version ?? "", @"^v(\d+)\."); return zahl.Success && int.Parse(zahl.Groups[1].Value) >= 22; }

    static string Starte(string argumente, int frist)
    {
        var info = new ProcessStartInfo("node", argumente) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8 };
        using (var prozess = Process.Start(info))
        {
            var text = prozess.StandardOutput.ReadToEndAsync(); var fehler = prozess.StandardError.ReadToEndAsync();
            if (!prozess.WaitForExit(frist)) { try { prozess.Kill(); } catch (InvalidOperationException) { } throw new TimeoutException(); }
            return text.Result + fehler.Result;
        }
    }

    static void PruefeZiel()
    {
        if (!Directory.Exists(Ziel) && !File.Exists(Ziel)) return;
        if ((File.GetAttributes(Ziel) & FileAttributes.ReparsePoint) != 0) throw new Halt(T("Dort liegt eine Verknüpfung auf einen anderen Ordner. Ich habe nichts verändert.", "A link to another folder is already there. Nothing was changed."));
        if (Directory.Exists(Path.Combine(Ziel, ".git"))) throw new Halt(T("Crashtest wurde hier mit Git installiert. Aktualisiere es mit: git pull --ff-only", "Crashtest was installed with Git here. Update it with: git pull --ff-only"));
        if (!Vorhanden) throw new Halt(T("Dort liegt schon ein Ordner namens crashtest, der nicht von diesem Programm stammt. Ich habe nichts verändert.", "A folder named crashtest that this program did not create is already there. Nothing was changed."));
    }

    // Lädt, entpackt und tauscht erst am Ende. Scheitert etwas, bleibt der alte Stand.
    public static string Installiere(Action<double, string> melde)
    {
        PruefeZiel();
        var lager = Path.Combine(Basis, ".crashtest-setup-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(lager);
        try
        {
            melde(0.08, T("Lade Crashtest von GitHub", "Downloading Crashtest from GitHub"));
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            var paket = Path.Combine(lager, "paket.zip");
            try { using (var netz = new WebClient()) netz.DownloadFile(Quelle, paket); }
            catch (WebException) { throw new Halt(T("GitHub ist nicht erreichbar. Prüfe die Internetverbindung und versuche es noch einmal.", "Cannot reach GitHub. Check your connection and try again.")); }
            melde(0.45, T("Entpacke", "Unpacking"));
            ZipFile.ExtractToDirectory(paket, Path.Combine(lager, "neu"));
            var neu = Directory.GetDirectories(Path.Combine(lager, "neu")).FirstOrDefault(ordner => File.Exists(Path.Combine(ordner, "SKILL.md")));
            if (neu == null) throw new Halt(T("Das Paket von GitHub ist unvollständig. Ich habe nichts verändert.", "The package from GitHub is incomplete. Nothing was changed."));
            File.WriteAllText(Path.Combine(neu, Marke), DateTime.UtcNow.ToString("o"));

            melde(0.6, T("Richte den Skill ein", "Setting up the skill"));
            PruefeZiel();
            Directory.CreateDirectory(Path.GetDirectoryName(Ziel));
            var alt = Path.Combine(lager, "crashtest");
            var ersetzt = Directory.Exists(Ziel);
            if (ersetzt) Directory.Move(Ziel, alt);
            try { Directory.Move(neu, Ziel); } catch { if (ersetzt) Directory.Move(alt, Ziel); throw; }
            // Der alte Stand kommt in den Papierkorb, falls jemand darin etwas geändert hat.
            if (ersetzt) Microsoft.VisualBasic.FileIO.FileSystem.DeleteDirectory(alt, Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs, Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin);

            if (!NodeReicht(Node()) || Browser() == null) return T("Installiert, aber noch nicht getestet. Für Website-Tests fehlt Node.js 22 oder ein Browser.", "Installed, but not tested yet. Website tests need Node.js 22 and a browser.");
            melde(0.8, T("Probelauf", "Test run"));
            string ausgabe;
            try { ausgabe = Starte(string.Format("\"{0}\" \"{1}\" --nur laden --out \"{2}\"", Path.Combine(Ziel, @"scripts\web.mjs"), Path.Combine(Ziel, @"test\heil.html"), Path.Combine(lager, "probe")), 90000); }
            catch (TimeoutException) { ausgabe = ""; }
            return Regex.IsMatch(ausgabe, @"(^|\n)0 Funde") ? null : T("Installiert, aber der Probelauf ist gescheitert. Bitte Claude, den Fehler zu suchen.", "Installed, but the test run failed. Ask Claude to look into it.");
        }
        finally { try { Directory.Delete(lager, true); } catch (IOException) { } catch (UnauthorizedAccessException) { } }
    }
}

// Spielt die Bilder aus logo-splash.svg ab, damit Logo und Installer dieselbe Bewegung haben.
public class Spritzer : Canvas
{
    const double Aufprall = 0.34, Ende = 2.8;
    readonly List<double[]> zahlen = new List<double[]>();
    readonly List<int[]> laengen = new List<int[]>();
    readonly List<Form> formen = new List<Form>();
    readonly TranslateTransform lage = new TranslateTransform();
    double[] zeiten; int bilder; Stopwatch uhr; double start;

    public Spritzer()
    {
        Width = Height = 512; RenderTransform = lage;
        var svg = new XmlDocument();
        using (var strom = Assembly.GetExecutingAssembly().GetManifestResourceStream("splash.svg")) svg.Load(strom);
        foreach (XmlElement pfad in svg.GetElementsByTagName("path"))
        {
            var lauf = (XmlElement)pfad.FirstChild; var werte = lauf.GetAttribute("values").Split(';');
            var dauer = double.Parse(lauf.GetAttribute("dur").TrimEnd('s'), CultureInfo.InvariantCulture);
            zeiten = lauf.GetAttribute("keyTimes").Split(';').Select(t => double.Parse(t, CultureInfo.InvariantCulture) * dauer).ToArray(); bilder = werte.Length;
            laengen.Add(werte[0].Split(new[] { 'z' }, StringSplitOptions.RemoveEmptyEntries).Select(teil => Lies(teil).Length).ToArray());
            zahlen.AddRange(werte.Select(Lies));
            var form = new Form { Fill = (Brush)new BrushConverter().ConvertFromString(pfad.GetAttribute("fill")) };
            formen.Add(form); Children.Add(form);
        }
        if (SystemParameters.ClientAreaAnimation) Spiele(0); else Male(Ende);
    }
    static double[] Lies(string text) { return Regex.Matches(text, @"-?\d*\.?\d+").Cast<Match>().Select(m => double.Parse(m.Value, CultureInfo.InvariantCulture)).ToArray(); }

    public void Nochmal() { if (SystemParameters.ClientAreaAnimation) Spiele(Aufprall); }
    void Spiele(double ab) { start = ab; CompositionTarget.Rendering -= Bild; uhr = Stopwatch.StartNew(); CompositionTarget.Rendering += Bild; }
    void Bild(object sender, EventArgs e) { var t = start + uhr.Elapsed.TotalSeconds; Male(Math.Min(t, Ende)); if (t >= Ende) CompositionTarget.Rendering -= Bild; }

    void Male(double t)
    {
        var i = 0; while (i < bilder - 2 && zeiten[i + 1] <= t) i++;
        var f = Math.Min(1, (t - zeiten[i]) / (zeiten[i + 1] - zeiten[i]));
        lage.Y = t < Aufprall ? -400 * (1 - Math.Pow(t / Aufprall, 1.8)) : 0;
        for (var p = 0; p < formen.Count; p++)
        {
            double[] a = zahlen[p * bilder + i], b = zahlen[p * bilder + i + 1]; var n = 0;
            Func<double> z = () => { var wert = a[n] + (b[n] - a[n]) * f; n++; return wert; };
            var flaeche = new StreamGeometry { FillRule = FillRule.Nonzero };
            using (var stift = flaeche.Open()) foreach (var laenge in laengen[p])
            {
                var hier = new Point(z(), z()); stift.BeginFigure(hier, true, true);
                for (var s = 0; s < (laenge - 2) / 6; s++) { var c1 = new Point(hier.X + z(), hier.Y + z()); var c2 = new Point(hier.X + z(), hier.Y + z()); hier = new Point(hier.X + z(), hier.Y + z()); stift.BezierTo(c1, c2, hier, false, false); }
            }
            flaeche.Freeze(); formen[p].Data = flaeche;
        }
    }
}

// Fortschritt: Blut läuft an der Oberkante der Leiste entlang und tropft hinter sich herunter.
public class Blutrand : FrameworkElement
{
    public double Soll; double ist, vorher; readonly Stopwatch uhr = Stopwatch.StartNew(); readonly double[] tropfen = new double[24];
    static readonly Brush Rot = new SolidColorBrush(Color.FromRgb(0xc2, 0x0f, 0x1c));
    public Blutrand() { IsHitTestVisible = false; Loaded += delegate { CompositionTarget.Rendering += Bild; }; Unloaded += delegate { CompositionTarget.Rendering -= Bild; }; }
    void Bild(object sender, EventArgs e)
    {
        var jetzt = uhr.Elapsed.TotalSeconds; var dt = Math.Min(0.05, jetzt - vorher); vorher = jetzt;
        if (Soll == 0) { if (ist > 0) { ist = 0; Array.Clear(tropfen, 0, tropfen.Length); InvalidateVisual(); } return; }
        ist += (Soll - ist) * (1 - Math.Exp(-dt * 5));
        for (var i = 0; i < tropfen.Length; i++) if ((i + 0.7) / tropfen.Length < ist) tropfen[i] += (8 + 26 * Math.Pow(Math.Sin(i * 12.9) * 0.5 + 0.5, 2) - tropfen[i]) * (1 - Math.Exp(-dt * 1.6));
        InvalidateVisual();
    }
    protected override void OnRender(DrawingContext g)
    {
        if (ist < 0.004) return;
        g.DrawRoundedRectangle(Rot, null, new Rect(-8, -3, ActualWidth * ist + 8, 9), 4.5, 4.5);
        for (var i = 0; i < tropfen.Length; i++) if (tropfen[i] > 1) { var x = (i + 0.5 + Math.Sin(i * 7.3) * 0.3) / tropfen.Length * ActualWidth; var r = 2.6 + Math.Abs(Math.Sin(i * 5.1)) * 2; g.DrawRoundedRectangle(Rot, null, new Rect(x - r * 0.7, 0, r * 1.4, tropfen[i] + 3), r * 0.7, r * 0.7); g.DrawEllipse(Rot, null, new Point(x, tropfen[i] + 3), r, r * 1.3); }
    }
}

public class Fenster : Window
{
    const string Aufbau = @"
<Grid xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' Background='#E4E7EA' TextElement.FontFamily='Bahnschrift, Segoe UI' TextElement.FontSize='16' TextElement.Foreground='#16090B'>
  <Grid.Resources>
    <Style TargetType='Button'>
      <Setter Property='Foreground' Value='White'/><Setter Property='Background' Value='#C20F1C'/><Setter Property='FontSize' Value='19'/><Setter Property='FontWeight' Value='Bold'/><Setter Property='FocusVisualStyle' Value='{x:Null}'/><Setter Property='Cursor' Value='Hand'/>
      <Setter Property='Template'><Setter.Value><ControlTemplate TargetType='Button'>
        <Border x:Name='ring' BorderThickness='3' BorderBrush='Transparent' Padding='3'><Border x:Name='grund' Background='{TemplateBinding Background}' Padding='26,13,26,12'><ContentPresenter HorizontalAlignment='Center'/></Border></Border>
        <ControlTemplate.Triggers>
          <Trigger Property='IsMouseOver' Value='True'><Setter TargetName='grund' Property='Background' Value='#E01525'/></Trigger>
          <Trigger Property='IsPressed' Value='True'><Setter TargetName='grund' Property='Background' Value='#7D0711'/></Trigger>
          <Trigger Property='IsKeyboardFocused' Value='True'><Setter TargetName='ring' Property='BorderBrush' Value='White'/></Trigger>
          <Trigger Property='IsEnabled' Value='False'><Setter TargetName='grund' Property='Background' Value='#4A2A2D'/></Trigger>
        </ControlTemplate.Triggers></ControlTemplate></Setter.Value></Setter>
    </Style>
  </Grid.Resources>
  <Grid.RowDefinitions><RowDefinition/><RowDefinition Height='118'/></Grid.RowDefinitions>
  <Grid.ColumnDefinitions><ColumnDefinition Width='390'/><ColumnDefinition/></Grid.ColumnDefinitions>
  <Viewbox x:Name='bild' Margin='26,14,4,10'/>
  <StackPanel Grid.Column='1' VerticalAlignment='Center' Margin='10,0,40,0'>
    <StackPanel Orientation='Horizontal'><TextBlock Text='Crashtest' FontSize='58' FontWeight='Bold'/><Border Background='#C20F1C' VerticalAlignment='Center' Margin='16,8,0,0' Padding='10,5,10,4'><TextBlock Text='Beta' Foreground='White' FontWeight='Bold' FontSize='18'/></Border></StackPanel>
    <TextBlock x:Name='worum' TextWrapping='Wrap' LineHeight='23' Margin='0,4,0,20'/>
    <StackPanel x:Name='zeilen'/>
    <TextBlock x:Name='ehrlich' TextWrapping='Wrap' LineHeight='21' FontSize='15' Foreground='#A90D17' Margin='0,18,0,0'/>
  </StackPanel>
  <Grid Grid.Row='1' Grid.ColumnSpan='2' Background='#16090B'>
    <Grid x:Name='rand'/>
    <Grid Margin='40,14,34,0'><Grid.ColumnDefinitions><ColumnDefinition/><ColumnDefinition Width='Auto'/></Grid.ColumnDefinitions>
      <TextBlock x:Name='stand' Foreground='White' FontSize='19' TextWrapping='Wrap' VerticalAlignment='Center' Margin='0,0,24,0' AutomationProperties.LiveSetting='Polite'/>
      <Button x:Name='knopf' Grid.Column='1' VerticalAlignment='Center' IsDefault='True'/></Grid>
  </Grid>
</Grid>";

    readonly Spritzer spritzer = new Spritzer(); readonly Blutrand rand = new Blutrand();
    readonly TextBlock stand; readonly Button knopf; readonly StackPanel zeilen; bool laeuft, fertig;

    public Fenster()
    {
        var grund = (Grid)XamlReader.Parse(Aufbau); Content = grund;
        Title = "Crashtest Setup"; Width = 900; Height = 590; ResizeMode = ResizeMode.CanMinimize; WindowStartupLocation = WindowStartupLocation.CenterScreen; UseLayoutRounding = true;
        ((Viewbox)grund.FindName("bild")).Child = spritzer; ((Grid)grund.FindName("rand")).Children.Add(rand);
        stand = (TextBlock)grund.FindName("stand"); knopf = (Button)grund.FindName("knopf"); zeilen = (StackPanel)grund.FindName("zeilen");
        ((TextBlock)grund.FindName("worum")).Text = Einbau.T("Skill für Claude Code. Versucht deine Website, dein Browserspiel oder dein Roblox-Spiel kaputtzukriegen.", "A skill for Claude Code. Tries hard to break your website, browser game or Roblox game.");
        ((TextBlock)grund.FindName("ehrlich")).Text = Einbau.T("Beta: Fehler sind normal. Der Roblox-Teil lief noch nie in einem echten Studio. Teste nur lokale Kopien mit Testdaten.", "Beta: expect bugs. The Roblox part has never run in a real Studio. Reports are in German. Only test local copies with test data.");
        knopf.Content = Einbau.Vorhanden ? Einbau.T("Aktualisieren", "Update") : Einbau.T("Installieren", "Install");
        stand.Text = Einbau.T("Bereit. Es wird nur dieser eine Ordner angelegt.", "Ready. This only creates that one folder.");
        knopf.Click += Druck;
        Closing += (s, e) => e.Cancel = laeuft;
        Loaded += async delegate { knopf.Focus(); await Pruefe(); };
    }

    async Task Pruefe()
    {
        var node = await Task.Run(() => Einbau.Node()); var browser = Einbau.Browser();
        zeilen.Children.Clear();
        Zeile("Node.js 22", node == null ? null : Einbau.NodeReicht(node) ? node : node + Einbau.T(" ist zu alt", " is too old"), Einbau.NodeReicht(node), "https://nodejs.org");
        Zeile("Browser", browser, browser != null, "https://www.google.com/chrome/");
        Zeile(Einbau.T("Ordner", "Folder"), Einbau.Ziel, true, null);
    }
    void Zeile(string name, string wert, bool gut, string holen)
    {
        var zeile = new DockPanel { Margin = new Thickness(0, 5, 0, 5) };
        zeile.Children.Add(new TextBlock { Text = name, Width = 104, FontWeight = FontWeights.Bold });
        var text = new TextBlock { Text = wert ?? Einbau.T("fehlt", "missing"), TextWrapping = TextWrapping.Wrap };
        if (!gut)
        {
            text.Foreground = new SolidColorBrush(Color.FromRgb(0xa9, 0x0d, 0x17)); text.Inlines.Add("  ");
            var link = new Hyperlink(new Run(Einbau.T("Herunterladen", "Download"))) { NavigateUri = new Uri(holen), Foreground = text.Foreground };
            link.RequestNavigate += (s, e) => Process.Start(e.Uri.AbsoluteUri); text.Inlines.Add(link);
        }
        zeile.Children.Add(text); zeilen.Children.Add(zeile);
    }

    async void Druck(object sender, RoutedEventArgs e)
    {
        if (fertig) { Close(); return; }
        laeuft = true; knopf.IsEnabled = false; rand.Soll = 0.02;
        try
        {
            var hinweis = await Task.Run(() => Einbau.Installiere((anteil, text) => Dispatcher.Invoke(() => { rand.Soll = anteil; stand.Text = text; })));
            rand.Soll = 1; fertig = true; spritzer.Nochmal();
            stand.Text = hinweis ?? Einbau.T("Installiert. Öffne eine neue Sitzung in Claude Code und tippe /crashtest", "Installed. Open a new Claude Code session and type /crashtest");
            knopf.Content = Einbau.T("Schließen", "Close");
        }
        catch (Exception fehler)
        {
            rand.Soll = 0; knopf.Content = Einbau.T("Nochmal", "Try again");
            stand.Text = fehler is Halt ? fehler.Message : Einbau.T("Das hat nicht geklappt: ", "That did not work: ") + fehler.Message;
        }
        laeuft = false; knopf.IsEnabled = true; knopf.Focus(); await Pruefe();
    }

    [STAThread]
    public static void Main() { new Application().Run(new Fenster()); }
}
