using System;
using System.IO;
using System.Text;
using System.Reflection;
using System.Diagnostics;
using System.IO.Compression;
using System.Windows.Forms;

internal static class StreamLab {
    static string Quote(string arg) {
        if (arg.Contains("\"")) throw new ArgumentException("Invalid path");
        return "\"" + arg.TrimEnd('\\') + (arg.EndsWith("\\") ? new string('\\', 2 * (arg.Length-arg.TrimEnd('\\').Length)) : "") + "\"";
    }
    static void Send(string text) {
        var bytes = Encoding.UTF8.GetBytes(text);
        using (var output = Console.OpenStandardOutput()) output.Write(bytes,0,bytes.Length);
    }
    [STAThread]
    static int Main(string[] args) {
        Application.EnableVisualStyles();
        bool cli = args.Length==3 && args[0]=="--extract";
        string temp=null;
        try {
            if (args.Length==1 && (args[0]=="--source" || args[0]=="--destination" || args[0]=="--resume")) {
                bool archive=args[0]=="--source", recovery=args[0]=="--resume";
                using(var form=new Form()) {
                    form.Text=recovery?"StreamLab - Resume job":archive?"StreamLab - Open archive":"StreamLab - Output folder";
                    form.StartPosition=FormStartPosition.CenterScreen;
                    form.FormBorderStyle=FormBorderStyle.FixedDialog;
                    form.MaximizeBox=false;
                    form.MinimizeBox=false;
                    form.TopMost=true;
                    form.ClientSize=new System.Drawing.Size(570,148);
                    form.Font=new System.Drawing.Font("Segoe UI",10);
                    var label=new Label {Left=18,Top=14,Width=530,Text=recovery?"Select your StreamLab-XXXXXX job folder containing work and unpacked":archive?"Choose a trusted archive or paste a local file path":"Choose an existing folder or paste a local folder path"};
                    var box=new TextBox {Left=18,Top=48,Width=421};
                    var browse=new Button {Left=450,Top=45,Width=100,Height=32,Text="Browse..."};
                    var ok=new Button {Left=450,Top=96,Width=100,Height=32,Text="Select"};
                    var cancel=new Button {Left=338,Top=96,Width=100,Height=32,Text="Cancel",DialogResult=DialogResult.Cancel};
                    browse.Click+=delegate {
                        if(archive) {
                            using(var d=new OpenFileDialog()){
                                d.Filter="FreeArc archive|*.arc;*.bin|All files|*.*";
                                d.RestoreDirectory=true;
                                if(d.ShowDialog(form)==DialogResult.OK)box.Text=d.FileName;
                            }
                        } else {
                            using(var d=new FolderBrowserDialog()){
                                if(d.ShowDialog(form)==DialogResult.OK)box.Text=d.SelectedPath;
                            }
                        }
                    };
                    ok.Click+=delegate {
                        string p=box.Text.Trim().Trim('"');
                        if(!System.Text.RegularExpressions.Regex.IsMatch(p,@"^[A-Za-z]:[\\/]") ||
                            !(archive?File.Exists(p):Directory.Exists(p))) {
                            label.Text="Enter an existing local path, including the drive letter.";
                            return;
                        }
                        Send(Path.GetFullPath(p));
                        form.DialogResult=DialogResult.OK;
                    };
                    form.Controls.AddRange(new Control[]{label,box,browse,cancel,ok});
                    form.AcceptButton=ok;
                    form.CancelButton=cancel;
                    form.Shown+=delegate {form.Activate();box.Focus();};
                    form.ShowDialog();
                }
                return 0;
            }
            var node=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),@"nodejs\node.exe");
            var edge=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),@"Microsoft\Edge\Application\msedge.exe");
            if (!File.Exists(node) || FileVersionInfo.GetVersionInfo(node).FileMajorPart<22)
                throw new Exception("Install Node.js 22.15 or later (x64) in Program Files first.");
            if (!cli && !File.Exists(edge)) throw new Exception("Microsoft Edge is required.");
            var asm=Assembly.GetExecutingAssembly();
            temp=Path.Combine(Path.GetTempPath(),"StreamLab-"+Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(Path.Combine(temp,"ui"));
            foreach (string name in asm.GetManifestResourceNames()) {
                var file=Path.Combine(temp,name.Replace("__",Path.DirectorySeparatorChar.ToString()));
                using(var stream=new GZipStream(asm.GetManifestResourceStream(name),CompressionMode.Decompress))
                using(var output=new FileStream(file,FileMode.CreateNew,FileAccess.Write)) stream.CopyTo(output);
            }
            var info=new ProcessStartInfo(node,"desktop.cjs "+Quote(asm.Location)+" "+Quote(edge));
            if(cli) info.Arguments+=" --extract "+Quote(Path.GetFullPath(args[1]))+" "+Quote(Path.GetFullPath(args[2]));
            info.WorkingDirectory=temp;
            info.UseShellExecute=false;
            info.CreateNoWindow=true;
            info.RedirectStandardError=true;
            info.StandardErrorEncoding=Encoding.UTF8;
            info.EnvironmentVariables.Remove("NODE_OPTIONS");
            info.EnvironmentVariables.Remove("NODE_PATH");
            using(var proc=Process.Start(info)) {
                string msg=proc.StandardError.ReadToEnd();
                proc.WaitForExit();
                if(proc.ExitCode!=0 && !cli) MessageBox.Show(msg,"StreamLab");
                return proc.ExitCode;
            }
        } catch(Exception ex) {
            if(!cli)MessageBox.Show(ex.Message,"StreamLab");
            return 2;
        } finally {
            if(temp!=null)try {
                foreach(string name in Assembly.GetExecutingAssembly().GetManifestResourceNames())
                    File.Delete(Path.Combine(temp,name.Replace("__",Path.DirectorySeparatorChar.ToString())));
                Directory.Delete(Path.Combine(temp,"ui"));
                Directory.Delete(temp);
            } catch(IOException){} catch(UnauthorizedAccessException){}
        }
    }
}
